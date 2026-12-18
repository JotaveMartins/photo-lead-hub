// @ts-nocheck
import { inactiveCrmResponse } from "../_shared/account-access.ts";
import { authenticateCaller, canActFor } from "../_shared/caller-auth.ts";
import { GRAPH_BASE, buildCloudMessage, cloudRecipient, friendlyCloudError, splitMediaInput } from "../_shared/whatsapp-cloud.ts";
 import { createClient } from "npm:@supabase/supabase-js@2";
 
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
 
    const json = (body: unknown, status: number) =>
      new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    // Só usuário logado (dono da instância ou admin) ou o próprio backend podem enviar.
    const caller = await authenticateCaller(req, supabase, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));
    if (!caller) return json({ error: "Não autorizado" }, 401);

    const { lead_id, phone_number, jid, instance_id, type, content, media_base64, media_filename, media_mime_type, sent_by = 'ai' } = await req.json();

    // 1. Get instance details
    const { data: instance, error: instError } = await supabase
      .from("whatsapp_instances")
      .select("*")
      .eq("id", instance_id)
      .single();

    if (instError || !instance) throw new Error("Instance not found");
    if (!(await canActFor(caller, instance.user_id, supabase))) return json({ error: "Sem permissão para esta instância" }, 403);
    const inactive = await inactiveCrmResponse(supabase, instance.user_id, corsHeaders);
    if (inactive) return inactive;

    // WhatsApp oficial (Cloud API): envia pela Meta com o token guardado só no backend.
    if (instance.provider === "cloud_api") {
      const { data: account } = await supabase
        .from("whatsapp_cloud_accounts")
        .select("phone_number_id, access_token")
        .eq("instance_id", instance.id)
        .maybeSingle();
      if (!account?.access_token) return json({ error: "Conexão do WhatsApp oficial incompleta. Conecte o número de novo." }, 409);

      let leadWhatsapp: string | null = null;
      if (lead_id) {
        const { data: lead } = await supabase.from("leads").select("user_id, whatsapp").eq("id", lead_id).single();
        if (!lead) return json({ error: "Lead não encontrado" }, 404);
        if (lead.user_id !== instance.user_id) return json({ error: "Lead não pertence a esta conta" }, 403);
        leadWhatsapp = lead.whatsapp;
      }
      const to = cloudRecipient({ jid, phone: phone_number, leadWhatsapp });
      if (!to) return json({ error: "Número do contato não encontrado" }, 400);

      const graphHeaders = { Authorization: `Bearer ${account.access_token}` };
      let link: string | null = null;
      let mediaId: string | null = null;
      if (type !== "text") {
        let media: ReturnType<typeof splitMediaInput> = null;
        try { media = splitMediaInput(media_base64, media_mime_type); } catch { media = null; }
        if (!media) return json({ error: "Arquivo da mensagem inválido" }, 400);
        if (media.kind === "link") {
          link = media.link;
        } else {
          const form = new FormData();
          form.append("messaging_product", "whatsapp");
          form.append("type", media.mime);
          form.append("file", new Blob([media.bytes], { type: media.mime }), media_filename || "arquivo");
          const up = await fetch(`${GRAPH_BASE}/${account.phone_number_id}/media`, { method: "POST", headers: graphHeaders, body: form });
          const upJson = await up.json().catch(() => ({}));
          if (!up.ok || !upJson?.id) return json({ error: friendlyCloudError(upJson) }, 400);
          mediaId = upJson.id;
        }
      }

      let message: Record<string, unknown>;
      try {
        message = buildCloudMessage({ to, type, content, link, mediaId, filename: media_filename });
      } catch (e) {
        return json({ error: (e as Error).message }, 400);
      }
      const resp = await fetch(`${GRAPH_BASE}/${account.phone_number_id}/messages`, {
        method: "POST",
        headers: { ...graphHeaders, "Content-Type": "application/json" },
        body: JSON.stringify(message),
      });
      const cloudResult = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        console.error("cloud send error", resp.status, JSON.stringify(cloudResult).slice(0, 300));
        return json({ error: friendlyCloudError(cloudResult), code: cloudResult?.error?.code ?? null }, 400);
      }
      const wamid = cloudResult?.messages?.[0]?.id ?? null;

      // Alguém da equipe respondeu pelo CRM: a IA para nesta conversa até ser religada.
      if (sent_by !== "ai") {
        await supabase.from("inbox_conversations").update({ ai_enabled: false })
          .eq("instance_id", instance.id).eq("contact_number", to).eq("ai_enabled", true);
      }

      if (lead_id) {
        const { error: msgError } = await supabase.from("messages").insert({
          lead_id, direction: "outbound", type, content, media_url: link, media_mime_type, media_filename,
          whatsapp_message_id: wamid, sent_by, status: "sent",
        });
        if (msgError) console.error("Error saving outbound message:", msgError);
      }
      // Mesmo formato da Evolution (key.id) para o Inbox gravar o id e não duplicar.
      return json({ success: true, provider: "cloud_api", result: { key: { id: wamid }, messageId: wamid } }, 200);
    }


    let remoteJid = "";

    // 2. Get target identifier
    // Prefer the exact JID captured from WhatsApp (handles @lid contacts on newer versions)
    if (jid && String(jid).includes('@')) {
      remoteJid = jid;
    } else if (lead_id) {
      const { data: lead, error: leadError } = await supabase
        .from("leads")
        .select("*")
        .eq("id", lead_id)
        .single();

      if (leadError || !lead) throw new Error("Lead not found");
      if (lead.user_id !== instance.user_id) return json({ error: "Lead não pertence a esta conta" }, 403);
      remoteJid = lead.whatsapp.includes('@') ? lead.whatsapp : `${lead.whatsapp}@s.whatsapp.net`;
    } else if (phone_number) {
      remoteJid = phone_number.includes('@') ? phone_number : `${phone_number}@s.whatsapp.net`;
    } else {
      throw new Error("Either lead_id, phone_number or jid must be provided");
    }

    let endpoint = "";
    let body: any = { number: remoteJid };
 
     if (type === "text") {
       endpoint = `/message/sendText/${instance.name}`;
       body.text = content;
     } else if (type === "audio") {
       endpoint = `/message/sendWhatsAppAudio/${instance.name}`;
       body.audio = media_base64;
     } else {
       endpoint = `/message/sendMedia/${instance.name}`;
       body.media = media_base64;
       body.mediatype = type; // image, video, document
       if (media_filename) body.fileName = media_filename;
       if (content) body.caption = content;
     }
 
    // 3. Send to Evolution API
    const { data: settingsRow } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", "evolution")
      .maybeSingle();
    const settings: any = settingsRow?.value || {};
    const finalBaseUrl = (instance.base_url || settings.base_url || Deno.env.get("EVOLUTION_API_URL") || "").replace(/\/+$/, "");
    const finalApiKey = instance.api_key || settings.api_key || Deno.env.get("EVOLUTION_API_KEY");

    if (!finalBaseUrl || !finalApiKey) {
      throw new Error("Evolution API not configured (Base URL or API Key missing)");
    }

    const response = await fetch(`${finalBaseUrl}${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": finalApiKey
      },
      body: JSON.stringify(body)
    });
 
     const result = await response.json();
     if (!response.ok) throw new Error(`Evolution API error: ${JSON.stringify(result)}`);
 
     // 4. Save outbound message to the lead message log (only for lead-based sends;
     //    inbox conversations save to inbox_messages separately).
     if (lead_id) {
       const { error: msgError } = await supabase
         .from("messages")
         .insert({
           lead_id,
           direction: "outbound",
           type,
           content,
           media_url: result.mediaUrl || null, // If API returns a URL
           media_mime_type,
           media_filename,
           whatsapp_message_id: result.key?.id || result.messageId,
           sent_by,
           status: "sent"
         });

       if (msgError) console.error("Error saving outbound message:", msgError);
     }
 
     return new Response(JSON.stringify({ success: true, result }), {
       headers: { ...corsHeaders, "Content-Type": "application/json" }
     });
   } catch (err) {
     return new Response(JSON.stringify({ error: err.message }), {
       status: 500,
       headers: { ...corsHeaders, "Content-Type": "application/json" }
     });
   }
 });