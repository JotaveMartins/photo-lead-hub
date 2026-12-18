// @ts-nocheck
import { inactiveCrmResponse } from "../_shared/account-access.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { buildQrDataUrl } from "../_shared/qrcode.ts";

const WEBHOOK_EVENTS = ["MESSAGES_UPSERT", "CONNECTION_UPDATE", "MESSAGES_UPDATE", "SEND_MESSAGE", "QRCODE_UPDATED"];

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const authHeader = req.headers.get("Authorization") ?? "";
    const { data: { user }, error: authError } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
    if (authError || !user) return new Response("Unauthorized", { status: 401 });
    const inactive = await inactiveCrmResponse(supabase, user.id, corsHeaders);
    if (inactive) return inactive;


    const { action, instanceId, targetInstanceId } = await req.json();

    const isAdmin = async () => {
      const { data, error } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });
      return !error && data === true;
    };
    const forbidden = () => new Response(JSON.stringify({ error: "Sem permissão para esta conexão" }), {
      status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
    // Carrega a conexão pelo id e confere se pertence ao usuário (ou se é admin).
    // O nome usado na Evolution vem sempre do banco, nunca do navegador.
    const loadOwnedInstance = async (id: string | undefined) => {
      if (!id) return null;
      const { data } = await supabase
        .from("whatsapp_instances")
        .select("id, user_id, name, instance_key, provider")
        .eq("id", id)
        .maybeSingle();
      // Conexões do WhatsApp oficial (cloud_api) não passam pela Evolution.
      if (!data || data.provider === "cloud_api") return null;
      if (data.user_id !== user.id && !(await isAdmin())) return null;
      return data as { id: string; user_id: string; name: string; instance_key: string | null };
    };
    const webhookSecret = Deno.env.get("EVOLUTION_WEBHOOK_SECRET");
    const webhookUrlFor = () => {
      const base = `${Deno.env.get("SUPABASE_URL")}/functions/v1/evolution-webhook`;
      return webhookSecret ? `${base}?secret=${encodeURIComponent(webhookSecret)}` : base;
    };

    const INSTANCE_ACTIONS = ["create-or-get-qr", "check-status", "disconnect", "delete", "set-webhook"];
    let instance: { id: string; user_id: string; name: string; instance_key: string | null } | null = null;
    let instanceName = "";
    if (INSTANCE_ACTIONS.includes(action)) {
      instance = await loadOwnedInstance(instanceId);
      if (!instance) return forbidden();
      instanceName = instance.instance_key || instance.name;
    }
    // Conexão que ainda não tem instance_key e cujo nome já é usado por outra conexão:
    // a instância com esse nome na Evolution pertence à outra, então não mexemos nela.
    let nameClash = false;
    if (instance && !instance.instance_key) {
      const [byKey, byName] = await Promise.all([
        supabase.from("whatsapp_instances").select("id").neq("id", instance.id).eq("instance_key", instanceName).limit(1),
        supabase.from("whatsapp_instances").select("id").neq("id", instance.id).eq("name", instanceName).limit(1),
      ]);
      nameClash = !!(byKey.data?.length || byName.data?.length);
    }
    const NAME_CONFLICT_MSG = "Já existe outra conexão com esse nome. Exclua esta e crie uma nova com outro nome.";
    if ((action === "test-connection" || action === "resync-webhooks") && !(await isAdmin())) return forbidden();
    const { data: settingsRow } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", "evolution")
      .maybeSingle();
    const settings: any = settingsRow?.value || {};
    const baseUrl = (settings.base_url || Deno.env.get("EVOLUTION_API_URL") || "").replace(/\/+$/, "");
    const apiKey = settings.api_key || Deno.env.get("EVOLUTION_API_KEY");

    if (!baseUrl || !apiKey) {
      throw new Error("Evolution API URL or Key not configured. Set them under Admin → Configurações.");
    }

    if (action === "test-connection") {
      const resp = await fetch(`${baseUrl}/instance/fetchInstances`, {
        headers: { apikey: apiKey },
      });
      const text = await resp.text();
      let parsed: any = null;
      try { parsed = JSON.parse(text); } catch { /* ignore */ }
      if (!resp.ok) {
        return new Response(
          JSON.stringify({ ok: false, status: resp.status, error: parsed?.message || text.slice(0, 300) }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const count = Array.isArray(parsed) ? parsed.length : 0;
      return new Response(
        JSON.stringify({ ok: true, status: resp.status, instances: count, baseUrl }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "create-or-get-qr") {
      console.log(`Action: create-or-get-qr for ${instanceName}`);

      // Uma conexão nova não pode reaproveitar o nome de outra conexão na Evolution,
      // senão duas contas passam a dividir o mesmo WhatsApp.
      if (nameClash) {
        return new Response(JSON.stringify({ status: "name_conflict", error: NAME_CONFLICT_MSG }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // 1. Check if instance exists
      const stateResp = await fetch(`${baseUrl}/instance/connectionState/${instanceName}`, {
        headers: { apikey: apiKey },
      });

      let qrcode = null;

      if (stateResp.status === 404) {
        console.log("Instance not found, creating...");
        const createResp = await fetch(`${baseUrl}/instance/create`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "apikey": apiKey },
          body: JSON.stringify({
            instanceName,
            qrcode: true,
            integration: "WHATSAPP-BAILEYS",
          }),
        });

        if (!createResp.ok) {
          const errData = await createResp.json();
          throw new Error(`Failed to create instance: ${JSON.stringify(errData)}`);
        }

        const createData = await createResp.json();
        qrcode = await buildQrDataUrl(
          createData?.qrcode?.base64 || createData?.base64,
          createData?.qrcode?.code || createData?.code,
        );
      } else {
        const stateData = await stateResp.json();
        if (stateData?.instance?.state === "open") {
          return new Response(JSON.stringify({ status: "connected" }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" }
          });
        }
        const connectResp = await fetch(`${baseUrl}/instance/connect/${instanceName}`, {
          headers: { apikey: apiKey },
        });
        const connectData = await connectResp.json();
        qrcode = await buildQrDataUrl(
          connectData?.base64 || connectData?.qrcode?.base64,
          connectData?.code || connectData?.qrcode?.code,
        );
      }

      // Always (re)configure webhook — covers instances created before webhook code existed
      const webhookUrl = webhookUrlFor();
      // Evolution API v2 expects payload wrapped in { webhook: {...} }
      const whResp = await fetch(`${baseUrl}/webhook/set/${instanceName}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "apikey": apiKey },
        body: JSON.stringify({
          webhook: {
            enabled: true,
            url: webhookUrl,
            webhookByEvents: false,
            webhookBase64: true,
            events: WEBHOOK_EVENTS,
          }
        })
      });
      if (!whResp.ok) {
        // Fallback to flat payload (older Evolution versions)
        await fetch(`${baseUrl}/webhook/set/${instanceName}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "apikey": apiKey },
          body: JSON.stringify({ url: webhookUrl, enabled: true, events: WEBHOOK_EVENTS })
        });
      }
      // Ignore group messages inside Evolution so group traffic never queues ahead of private chats.
      try {
        const curResp = await fetch(`${baseUrl}/settings/find/${instanceName}`, { headers: { apikey: apiKey } });
        const cur: any = curResp.ok ? await curResp.json().catch(() => ({})) : {};
        const sResp = await fetch(`${baseUrl}/settings/set/${instanceName}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "apikey": apiKey },
          body: JSON.stringify({
            rejectCall: cur?.rejectCall ?? false,
            msgCall: cur?.msgCall ?? "",
            alwaysOnline: cur?.alwaysOnline ?? false,
            readMessages: cur?.readMessages ?? false,
            readStatus: cur?.readStatus ?? false,
            syncFullHistory: cur?.syncFullHistory ?? false,
            groupsIgnore: true,
          }),
        });
        console.log("groupsIgnore set for", instanceName, "status:", sResp.status);
      } catch (e) {
        console.error("Failed to set groupsIgnore for", instanceName, e);
      }
      console.log("Webhook configured for", instanceName, "status:", whResp.status);

      const updateQuery = supabase.from("whatsapp_instances")
        .update({
          instance_key: instanceName,
          status: "connecting",
          qr_code: qrcode,
          qr_code_updated_at: qrcode ? new Date().toISOString() : null,
        });
      await updateQuery.eq("id", instance!.id);

      return new Response(JSON.stringify({ qrcode, status: "connecting" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (action === "check-status") {
      if (nameClash) {
        return new Response(JSON.stringify({ status: "disconnected" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }
      const stateResp = await fetch(`${baseUrl}/instance/connectionState/${instanceName}`, {
        headers: { apikey: apiKey },
      });
      if (!stateResp.ok) {
        return new Response(JSON.stringify({ status: "disconnected" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }
      const stateData = await stateResp.json();
      const state = stateData?.instance?.state || stateData?.state;
      let phoneNumber: string | null = null;
      if (state === "open") {
        try {
          const listResp = await fetch(`${baseUrl}/instance/fetchInstances?instanceName=${encodeURIComponent(instanceName)}`, {
            headers: { apikey: apiKey },
          });
          const listData = await listResp.json();
          const inst = Array.isArray(listData) ? listData[0] : listData;
          const ownerJid = inst?.instance?.owner || inst?.ownerJid || inst?.owner || inst?.instance?.ownerJid;
          if (ownerJid) phoneNumber = String(ownerJid).split("@")[0];
        } catch (_) { /* ignore */ }
        const upd = supabase.from("whatsapp_instances")
          .update({ status: "connected", phone_number: phoneNumber, instance_key: instanceName, qr_code: null, qr_code_updated_at: null });
        await upd.eq("id", instance!.id);
      }
      return new Response(JSON.stringify({ status: state === "open" ? "connected" : "connecting", phoneNumber }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (action === "disconnect") {
      if (!nameClash) try {
        await fetch(`${baseUrl}/instance/logout/${instanceName}`, {
          method: "DELETE",
          headers: { apikey: apiKey },
        });
      } catch (_) { /* ignore */ }
      const upd = supabase.from("whatsapp_instances")
        .update({ status: "disconnected", phone_number: null, qr_code: null, qr_code_updated_at: null });
      await upd.eq("id", instance!.id);
      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (action === "delete") {
      // Try logout then delete on Evolution (só se a instância com esse nome for desta conexão)
      if (!nameClash) try {
        await fetch(`${baseUrl}/instance/logout/${instanceName}`, {
          method: "DELETE", headers: { apikey: apiKey },
        });
      } catch (_) { /* ignore */ }
      if (!nameClash) try {
        await fetch(`${baseUrl}/instance/delete/${instanceName}`, {
          method: "DELETE", headers: { apikey: apiKey },
        });
      } catch (_) { /* ignore */ }

      // Delete linked inbox conversations + messages
      {
        const instanceId = instance!.id;
        const { data: convs } = await supabase
          .from("inbox_conversations").select("id").eq("instance_id", instanceId);
        const convIds = (convs || []).map((c: any) => c.id);
        if (convIds.length) {
          await supabase.from("inbox_messages").delete().in("conversation_id", convIds);
          await supabase.from("inbox_conversations").delete().in("id", convIds);
        }
        await supabase.from("whatsapp_instances").delete().eq("id", instanceId);
      }
      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (action === "transfer") {
      // Move all conversations (and messages via FK) from instanceId -> targetInstanceId
      const source = await loadOwnedInstance(instanceId);
      const target = await loadOwnedInstance(targetInstanceId);
      // Origem e destino precisam ser da mesma conta e o usuário precisa poder agir nela.
      if (!source || !target || source.user_id !== target.user_id) return forbidden();
      const { error: tErr } = await supabase
        .from("inbox_conversations")
        .update({ instance_id: target.id })
        .eq("instance_id", source.id)
        .eq("user_id", source.user_id);
      if (tErr) throw tErr;
      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (action === "set-webhook") {
      if (nameClash) {
        return new Response(JSON.stringify({ ok: false, error: NAME_CONFLICT_MSG }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }
      const webhookUrl = webhookUrlFor();
      const whResp = await fetch(`${baseUrl}/webhook/set/${instanceName}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "apikey": apiKey },
        body: JSON.stringify({
          webhook: { enabled: true, url: webhookUrl, webhookByEvents: false, webhookBase64: true, events: WEBHOOK_EVENTS }
        })
      });
      let body = await whResp.text();
      if (!whResp.ok) {
        const fallback = await fetch(`${baseUrl}/webhook/set/${instanceName}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "apikey": apiKey },
          body: JSON.stringify({ url: webhookUrl, enabled: true, events: WEBHOOK_EVENTS })
        });
        body = await fallback.text();
        if (!fallback.ok) throw new Error(`Webhook set failed: ${body}`);
      }
      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (action === "resync-webhooks") {
      // Admin: reaplica a URL do webhook (com o segredo) em todas as conexões já criadas na Evolution.
      // Não reconecta nem desconecta nenhum WhatsApp.
      const { data: rows } = await supabase
        .from("whatsapp_instances")
        .select("instance_key")
        .not("instance_key", "is", null);
      const webhookUrl = webhookUrlFor();
      const results: Record<string, number> = {};
      for (const r of rows || []) {
        try {
          const resp = await fetch(`${baseUrl}/webhook/set/${r.instance_key}`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "apikey": apiKey },
            body: JSON.stringify({ webhook: { enabled: true, url: webhookUrl, webhookByEvents: false, webhookBase64: true, events: WEBHOOK_EVENTS } }),
          });
          results[r.instance_key] = resp.status;
        } catch (_) {
          results[r.instance_key] = 0;
        }
      }
      const ok = Object.values(results).filter((st) => st >= 200 && st < 300).length;
      return new Response(JSON.stringify({ ok: true, total: (rows || []).length, updated: ok, withSecret: !!webhookSecret }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    return new Response(JSON.stringify({ error: "Invalid action" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  } catch (err) {
    console.error("Error in manage-evolution:", err);
    return new Response(JSON.stringify({ error: err.message }), { 
      status: 500, 
      headers: { ...corsHeaders, "Content-Type": "application/json" } 
    });
  }
});
