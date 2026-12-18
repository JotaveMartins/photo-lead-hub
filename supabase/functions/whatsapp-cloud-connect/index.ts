// @ts-nocheck
// Conclui a conexão do WhatsApp oficial depois do Cadastro Incorporado da Meta (coexistência).
// O navegador manda o código de uso único e os ids que a Meta devolveu; aqui no backend:
// 1. troca o código por um token da empresa (com o app secret, que nunca vai ao navegador);
// 2. confere que o token enxerga a conta (WABA) e que o número pertence a ela;
// 3. recusa número que já está ligado a outra conta do CRM;
// 4. assina o app na WABA apontando o webhook para whatsapp-cloud-webhook (override por conta,
//    sem mexer no webhook padrão do app);
// 5. grava a conexão (whatsapp_instances, provider cloud_api) e o token (whatsapp_cloud_accounts).
// Não registra o número (coexistência já está registrada) e não importa histórico nem contatos.
import { createClient } from "npm:@supabase/supabase-js@2";
import { inactiveCrmResponse } from "../_shared/account-access.ts";
import { authenticateCaller, canActFor } from "../_shared/caller-auth.ts";
import { GRAPH_BASE, digitsOnly, friendlyCloudError } from "../_shared/whatsapp-cloud.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const isGraphId = (v: unknown) => typeof v === "string" && /^\d{5,30}$/.test(v);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const caller = await authenticateCaller(req, db, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));
    if (!caller || caller.kind !== "user") return json({ error: "Não autorizado" }, 401);

    const body = await req.json().catch(() => ({}));

    // Desconectar: tira a assinatura do app na WABA e apaga o token; a conexão fica como desconectada.
    // O número continua funcionando normalmente no app WhatsApp Business do celular.
    if (body.action === "disconnect") {
      const { data: inst } = await db.from("whatsapp_instances").select("id, user_id, provider").eq("id", body.instance_id ?? "").maybeSingle();
      if (!inst || inst.provider !== "cloud_api") return json({ error: "Conexão não encontrada" }, 404);
      if (!(await canActFor(caller, inst.user_id, db))) return json({ error: "Sem permissão para esta conexão" }, 403);
      const { data: acc } = await db.from("whatsapp_cloud_accounts").select("waba_id, access_token").eq("instance_id", inst.id).maybeSingle();
      if (acc?.access_token) {
        const { count } = await db.from("whatsapp_cloud_accounts").select("instance_id", { count: "exact", head: true }).eq("waba_id", acc.waba_id);
        // Só tira a assinatura quando nenhum outro número da mesma WABA continua no CRM.
        if ((count ?? 0) <= 1) {
          const un = await fetch(`${GRAPH_BASE}/${acc.waba_id}/subscribed_apps`, { method: "DELETE", headers: { Authorization: `Bearer ${acc.access_token}` } });
          if (!un.ok) console.warn("cloud-disconnect: falha ao tirar assinatura", un.status);
        }
      }
      // Conversas e mensagens ficam no CRM; só a conexão para de funcionar.
      await db.from("whatsapp_cloud_accounts").delete().eq("instance_id", inst.id);
      await db.from("whatsapp_instances").update({ status: "disconnected", updated_at: new Date().toISOString() }).eq("id", inst.id);
      return json({ success: true });
    }

    const { code, waba_id, phone_number_id, business_id } = body;
    const ownerId: string = typeof body.user_id === "string" && body.user_id ? body.user_id : caller.userId;
    if (!(await canActFor(caller, ownerId, db))) return json({ error: "Sem permissão para esta conta" }, 403);
    const inactive = await inactiveCrmResponse(db, ownerId, corsHeaders);
    if (inactive) return inactive;

    if (typeof code !== "string" || !code || !isGraphId(waba_id) || !isGraphId(phone_number_id)) {
      return json({ error: "Dados do cadastro da Meta incompletos. Tente conectar de novo." }, 400);
    }

    // WABAs usadas por outro sistema com o mesmo app (ex.: Avanzo OS) não podem ser ligadas ao CRM:
    // o override do webhook desviaria as mensagens delas para cá.
    const reserved = (Deno.env.get("WHATSAPP_CLOUD_RESERVED_WABA_IDS") ?? "").split(",").map((v) => v.trim()).filter(Boolean);
    if (reserved.includes(waba_id)) {
      return json({ error: "Esta conta do WhatsApp já é usada em outro sistema da Avanzo e não pode ser conectada aqui." }, 409);
    }

    const appId = Deno.env.get("WHATSAPP_APP_ID");
    const appSecret = Deno.env.get("WHATSAPP_APP_SECRET");
    const verifyToken = Deno.env.get("WHATSAPP_CLOUD_VERIFY_TOKEN");
    if (!appId || !appSecret || !verifyToken) {
      return json({ error: "O WhatsApp oficial ainda não está configurado no servidor." }, 503);
    }

    // 1. Código -> token da empresa
    const tokenUrl = new URL(`${GRAPH_BASE}/oauth/access_token`);
    tokenUrl.searchParams.set("client_id", appId);
    tokenUrl.searchParams.set("client_secret", appSecret);
    tokenUrl.searchParams.set("code", code);
    const tokenResp = await fetch(tokenUrl.toString());
    const tokenJson = await tokenResp.json().catch(() => ({}));
    if (!tokenResp.ok || !tokenJson?.access_token) {
      console.error("cloud-connect: troca do código falhou", tokenResp.status, tokenJson?.error?.message);
      return json({ error: "A Meta não aceitou o código de conexão. Ele vale só 30 segundos: tente conectar de novo." }, 400);
    }
    const accessToken: string = tokenJson.access_token;
    const expiresAt = Number(tokenJson.expires_in) > 0 ? new Date(Date.now() + Number(tokenJson.expires_in) * 1000).toISOString() : null;
    const graph = (path: string, init?: RequestInit) =>
      fetch(`${GRAPH_BASE}/${path}`, { ...init, headers: { Authorization: `Bearer ${accessToken}`, ...(init?.headers ?? {}) } });

    // 2. O número precisa ser da WABA que o token enxerga
    const phonesResp = await graph(`${waba_id}/phone_numbers?fields=id,display_phone_number,verified_name,is_on_biz_app,platform_type`);
    const phones = await phonesResp.json().catch(() => ({}));
    if (!phonesResp.ok) return json({ error: friendlyCloudError(phones) }, 400);
    const phone = (phones.data ?? []).find((p: any) => String(p.id) === phone_number_id);
    if (!phone) return json({ error: "Esse número não pertence à conta do WhatsApp escolhida." }, 400);
    if (phone.is_on_biz_app === false) {
      return json({ error: "O CRM conecta só em coexistência: o número precisa continuar no app WhatsApp Business do celular." }, 400);
    }

    // 3. Número já ligado a outra conta do CRM?
    const { data: taken } = await db.from("whatsapp_cloud_accounts").select("instance_id, user_id")
      .eq("phone_number_id", phone_number_id).maybeSingle();
    if (taken && taken.user_id !== ownerId) {
      return json({ error: "Esse número já está conectado em outra conta do CRM." }, 409);
    }

    // 4. Assina o app na WABA com o webhook do CRM
    const callback = `${Deno.env.get("SUPABASE_URL")}/functions/v1/whatsapp-cloud-webhook`;
    const subResp = await graph(`${waba_id}/subscribed_apps`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ override_callback_uri: callback, verify_token: verifyToken }),
    });
    const subJson = await subResp.json().catch(() => ({}));
    if (!subResp.ok || subJson?.success === false) {
      console.error("cloud-connect: assinatura do webhook falhou", subResp.status, subJson?.error?.message);
      return json({ error: friendlyCloudError(subJson) }, 400);
    }

    // 5. Grava conexão e token
    const display = String(phone.display_phone_number ?? "");
    const now = new Date().toISOString();
    let instanceId: string | null = taken?.instance_id ?? null;
    if (!instanceId) {
      // Reconexão do mesmo número: reaproveita a conexão antiga e as conversas dela.
      const { data: previous } = await db.from("whatsapp_instances").select("id")
        .eq("user_id", ownerId).eq("provider", "cloud_api").eq("phone_number", digitsOnly(display))
        .order("created_at", { ascending: false }).limit(1);
      instanceId = previous?.[0]?.id ?? null;
    }
    if (instanceId) {
      await db.from("whatsapp_instances").update({ status: "connected", phone_number: digitsOnly(display), updated_at: now }).eq("id", instanceId);
    } else {
      const { data: inst, error: instErr } = await db.from("whatsapp_instances").insert({
        user_id: ownerId, name: `WhatsApp oficial ${display}`.trim(), provider: "cloud_api",
        status: "connected", phone_number: digitsOnly(display),
      }).select("id").single();
      if (instErr || !inst) throw instErr ?? new Error("Falha ao criar a conexão");
      instanceId = inst.id;
    }
    const { error: accErr } = await db.from("whatsapp_cloud_accounts").upsert({
      instance_id: instanceId, user_id: ownerId, business_id: isGraphId(business_id) ? business_id : null,
      waba_id, phone_number_id, display_phone_number: display, verified_name: phone.verified_name ?? null,
      is_coexistence: phone.is_on_biz_app !== false, access_token: accessToken, token_expires_at: expiresAt,
      webhook_subscribed_at: now, updated_at: now,
    }, { onConflict: "instance_id" });
    if (accErr) throw accErr;

    return json({ success: true, instance_id: instanceId, display_phone_number: display, verified_name: phone.verified_name ?? null });
  } catch (err) {
    console.error("whatsapp-cloud-connect error", err);
    return json({ error: "Não foi possível concluir a conexão do WhatsApp oficial." }, 500);
  }
});
