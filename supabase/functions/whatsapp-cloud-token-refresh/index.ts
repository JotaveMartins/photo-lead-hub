// @ts-nocheck
// Renova os tokens do WhatsApp oficial antes de vencerem.
// O Cadastro Incorporado da Meta entrega um token de usuário do sistema que vale 60 dias
// e pode ser renovado por mais 60 enquanto ainda estiver válido; vencido, o cliente teria
// de conectar o número de novo. Roda uma vez por dia pelo agendamento HTTP gerenciado
// (segredo privado de cron) e renova os que vencem nos próximos REFRESH_WINDOW_DAYS dias.
import { createClient } from "npm:@supabase/supabase-js@2";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { GRAPH_BASE, tokenNeedsRefresh } from "../_shared/whatsapp-cloud.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);
  const denied = authenticateCronRequest(req);
  if (denied) return denied;

  const appId = (Deno.env.get("WHATSAPP_APP_ID") ?? "").trim();
  const appSecret = (Deno.env.get("WHATSAPP_APP_SECRET") ?? "").trim();
  if (!appId || !appSecret) return json({ error: "WhatsApp oficial não configurado" }, 503);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: accounts, error } = await db.from("whatsapp_cloud_accounts")
    .select("instance_id, user_id, access_token, token_expires_at");
  if (error) return json({ error: "Falha ao ler as contas" }, 500);

  const now = new Date();
  const results: { instance_id: string; status: string }[] = [];
  for (const acc of accounts ?? []) {
    if (!tokenNeedsRefresh(acc.token_expires_at, now)) continue;
    const url = new URL(`${GRAPH_BASE}/oauth/access_token`);
    url.searchParams.set("grant_type", "fb_exchange_token");
    url.searchParams.set("client_id", appId);
    url.searchParams.set("client_secret", appSecret);
    url.searchParams.set("set_token_expires_in_60_days", "true");
    url.searchParams.set("fb_exchange_token", acc.access_token);
    try {
      const resp = await fetch(url.toString(), { signal: AbortSignal.timeout(15_000) });
      const body = await resp.json().catch(() => ({}));
      if (!resp.ok || !body?.access_token) {
        console.error("token refresh failed", acc.instance_id, resp.status, body?.error?.code);
        results.push({ instance_id: acc.instance_id, status: "failed" });
        continue;
      }
      const expiresIn = Number(body.expires_in);
      await db.from("whatsapp_cloud_accounts").update({
        access_token: body.access_token,
        token_expires_at: expiresIn > 0 ? new Date(now.getTime() + expiresIn * 1000).toISOString() : null,
        updated_at: now.toISOString(),
      }).eq("instance_id", acc.instance_id);
      results.push({ instance_id: acc.instance_id, status: "refreshed" });
    } catch (err) {
      console.error("token refresh error", acc.instance_id, err);
      results.push({ instance_id: acc.instance_id, status: "failed" });
    }
  }
  return json({ success: true, checked: accounts?.length ?? 0, results });
});
