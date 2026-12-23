// @ts-nocheck
// Envia para a Meta (API de Conversões para mensagens comerciais) as vendas da fila
// meta_conversion_events. A fila é preenchida pelo trigger enqueue_meta_purchase quando um lead
// com clique de anúncio de WhatsApp vai para Fechado Ganho.
//
// Quem pode chamar (verify_jwt = false, autenticação no código):
// - agendamento HTTP gerenciado (segredo privado de cron): processa a fila de todas as contas;
// - usuário logado, dono da conta ou admin, com {"user_id": "..."}: processa só aquela conta.
// Token do usuário do sistema da Avanzo, o mesmo para todos os clientes: META_CAPI_ACCESS_TOKEN,
// ou META_ACCESS_TOKEN (o dos relatórios) quando o primeiro não existir.
import { createClient } from "npm:@supabase/supabase-js@2";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { authenticateCaller, canActFor } from "../_shared/caller-auth.ts";
import { GRAPH_BASE } from "../_shared/whatsapp-cloud.ts";
import { buildConversionRequest, describeMetaError, MAX_ATTEMPTS, SEND_DELAY_MINUTES } from "../_shared/meta-conversions.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

const BATCH = 100;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = await req.json().catch(() => ({}));

  let onlyUserId: string | null = null;
  const fromCron = authenticateCronRequest(req) === null;
  if (!fromCron) {
    const caller = await authenticateCaller(req, db, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));
    if (!caller) return json({ error: "Não autorizado" }, 401);
    const target = typeof body?.user_id === "string" ? body.user_id : caller.kind === "user" ? caller.userId : null;
    if (!target) return json({ error: "Informe a conta" }, 400);
    if (!(await canActFor(caller, target, db))) return json({ error: "Sem permissão para esta conta" }, 403);
    onlyUserId = target;
  }

  const token = (Deno.env.get("META_CAPI_ACCESS_TOKEN") || Deno.env.get("META_ACCESS_TOKEN") || "").trim();
  if (!token) return json({ error: "Envio para a Meta ainda não configurado (falta o token)." }, 503);

  let query = db.from("meta_conversion_events")
    .select("id, user_id, lead_id, status, attempts, event_time, value")
    .in("status", ["pending", "error"])
    .lt("attempts", MAX_ATTEMPTS)
    .lt("created_at", new Date(Date.now() - SEND_DELAY_MINUTES * 60_000).toISOString())
    .order("created_at", { ascending: true })
    .limit(BATCH);
  if (onlyUserId) query = query.eq("user_id", onlyUserId);
  const { data: events, error } = await query;
  if (error) return json({ error: "Falha ao ler a fila" }, 500);

  const settingsCache = new Map<string, any>();
  const loadSettings = async (userId: string) => {
    if (!settingsCache.has(userId)) {
      const { data } = await db.from("meta_conversion_settings").select("*").eq("user_id", userId).maybeSingle();
      settingsCache.set(userId, data ?? { enabled: false });
    }
    return settingsCache.get(userId);
  };

  const now = new Date();
  const summary = { sent: 0, skipped: 0, error: 0 };
  const finish = async (id: string, status: string, detail: string | null, extra: Record<string, unknown> = {}) => {
    summary[status as keyof typeof summary] = (summary[status as keyof typeof summary] ?? 0) + 1;
    await db.from("meta_conversion_events")
      .update({ status, detail, updated_at: new Date().toISOString(), ...extra })
      .eq("id", id);
  };

  for (const ev of events ?? []) {
    try {
      const settings = await loadSettings(ev.user_id);
      const { data: lead, error: leadError } = await db.from("leads")
        .select("id, whatsapp, valor, deleted_at, stage_id").eq("id", ev.lead_id).maybeSingle();
      if (leadError) throw leadError;
      if (!lead || lead.deleted_at) {
        await finish(ev.id, "skipped", "Lead excluído.");
        continue;
      }

      // Saiu de Fechado Ganho antes do envio: tira da fila. Se voltar a ganho, entra de novo.
      const { data: stage, error: stageError } = await db.from("pipeline_stages")
        .select("stage_role").eq("id", lead.stage_id).maybeSingle();
      if (stageError) throw stageError;
      if (stage?.stage_role !== "won") {
        await db.from("meta_conversion_events").delete().eq("id", ev.id);
        summary.skipped++;
        continue;
      }

      // Clique de anúncio mais recente das conversas desse lead.
      const { data: conv } = await db.from("inbox_conversations")
        .select("ad_ctwa_clid, instance_id")
        .eq("lead_id", lead.id)
        .not("ad_ctwa_clid", "is", null)
        .order("ad_clicked_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      // Número da API oficial: a WABA do próprio número vai junto.
      let wabaId: string | null = null;
      if (conv?.instance_id) {
        const { data: cloud } = await db.from("whatsapp_cloud_accounts")
          .select("waba_id").eq("instance_id", conv.instance_id).maybeSingle();
        wabaId = cloud?.waba_id ?? null;
      }

      const value = lead.valor ?? ev.value;
      const built = await buildConversionRequest(settings, {
        eventId: ev.id,
        eventTime: ev.event_time,
        value,
        leadPhone: lead.whatsapp,
        ctwaClid: conv?.ad_ctwa_clid ?? null,
        wabaId,
      }, now);

      if (built.kind === "skip") {
        await finish(ev.id, "skipped", built.reason);
        continue;
      }
      if (built.kind === "error") {
        // Configuração incompleta: fica como erro, sem gastar tentativa, até o admin corrigir.
        await finish(ev.id, "error", built.reason);
        continue;
      }

      const resp = await fetch(`${GRAPH_BASE}/${encodeURIComponent(built.datasetId)}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(built.body),
        signal: AbortSignal.timeout(15_000),
      });
      const respBody = await resp.json().catch(() => ({}));
      if (resp.ok && Number(respBody?.events_received ?? 0) > 0) {
        await finish(ev.id, "sent", built.body.test_event_code ? "Enviado como evento de teste." : null, {
          sent_at: new Date().toISOString(),
          ctwa_clid: conv?.ad_ctwa_clid ?? null,
          value,
        });
      } else {
        console.error("meta conversion refused", ev.id, resp.status, respBody?.error?.code, respBody?.error?.error_subcode, respBody?.error?.error_user_msg ?? respBody?.error?.message);
        await finish(ev.id, "error", describeMetaError(resp.status, respBody), { attempts: (ev.attempts ?? 0) + 1 });
      }
    } catch (err) {
      console.error("meta conversion error", ev.id, err);
      await finish(ev.id, "error", "Falha de conexão com a Meta. Nova tentativa no próximo ciclo.", {
        attempts: (ev.attempts ?? 0) + 1,
      });
    }
  }

  return json({ success: true, processed: events?.length ?? 0, ...summary });
});
