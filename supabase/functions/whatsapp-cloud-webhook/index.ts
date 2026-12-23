// @ts-nocheck
// Webhook do WhatsApp oficial (Cloud API da Meta) para os números conectados ao CRM.
// A Meta chega aqui pelo override_callback_uri que o whatsapp-cloud-connect grava em cada
// conta conectada; o webhook padrão do app (Avanzo OS) continua igual.
//
// Regras:
// - GET só confirma a assinatura do webhook com WHATSAPP_CLOUD_VERIFY_TOKEN.
// - POST só é aceito com X-Hub-Signature-256 válido (WHATSAPP_APP_SECRET). Sem o segredo
//   configurado, nada é aceito.
// - Só números presentes em whatsapp_cloud_accounts (gravados pelo backend) são processados;
//   os outros recebem 200 e são ignorados.
// - A mensagem é salva antes de baixar mídia; o download roda em segundo plano.
// - Histórico (history) e contatos (smb_app_state_sync) NÃO são importados aqui.
// - IA conversacional: só para contas de administrador (fase de teste), com a IA ligada em
//   ai_config, em conversas individuais. Com frase gatilho, só começa quando o cliente manda a
//   frase. Mensagem enviada pelo celular (eco do app) pausa a IA na conversa.
import { createClient } from "npm:@supabase/supabase-js@2";
import { GRAPH_BASE, isValidMetaSignature, parseCloudWebhook } from "../_shared/whatsapp-cloud.ts";
import { mediaLimitBytes, overLimitBody } from "../_shared/media-limits.ts";
import { decideAiStart } from "../_shared/ai-conversation.ts";
import { adReferralColumns } from "../_shared/meta-conversions.ts";

const MEDIA_DOWNLOAD_TIMEOUT_MS = 20_000;
const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif",
  "video/mp4": "mp4", "video/3gpp": "3gp", "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/mp4": "m4a",
  "audio/aac": "aac", "audio/amr": "amr", "application/pdf": "pdf",
};

const runInBackground = (job: Promise<unknown>) => {
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(job);
};

const ok = (body: Record<string, unknown> = { success: true }) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

// Mesma chave de comparação de número do evolution-webhook (DDI e nono dígito).
const whatsappMatchKey = (value: string | null | undefined) => {
  let d = String(value || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("55") && d.length > 11) d = d.slice(2);
  if (d.length > 11) d = d.slice(-11);
  if (d.length === 11 && d[2] === "9") d = d.slice(0, 2) + d.slice(3);
  return d;
};

async function storeCloudMedia(db: any, account: any, msg: any, savedId: string) {
  const maxBytes = mediaLimitBytes(msg.type, msg.mimeType);
  try {
    const metaResp = await fetch(`${GRAPH_BASE}/${msg.mediaId}?phone_number_id=${account.phone_number_id}`, {
      headers: { Authorization: `Bearer ${account.access_token}` },
      signal: AbortSignal.timeout(MEDIA_DOWNLOAD_TIMEOUT_MS),
    });
    const meta = await metaResp.json().catch(() => ({}));
    if (!metaResp.ok || !meta?.url) {
      console.error("cloud media lookup failed", metaResp.status, JSON.stringify(meta).slice(0, 300));
      return;
    }
    if (Number(meta.file_size) > maxBytes) {
      await db.from("inbox_messages").update({ body: overLimitBody(msg.type, msg.mimeType, msg.body) }).eq("id", savedId);
      return;
    }
    const fileResp = await fetch(meta.url, {
      headers: { Authorization: `Bearer ${account.access_token}` },
      signal: AbortSignal.timeout(MEDIA_DOWNLOAD_TIMEOUT_MS),
    });
    if (!fileResp.ok) {
      console.error("cloud media download failed", fileResp.status);
      return;
    }
    const bytes = new Uint8Array(await fileResp.arrayBuffer());
    if (bytes.length > maxBytes) {
      await db.from("inbox_messages").update({ body: overLimitBody(msg.type, msg.mimeType, msg.body) }).eq("id", savedId);
      return;
    }
    const mime = String(meta.mime_type || msg.mimeType || "application/octet-stream").split(";")[0].trim().toLowerCase();
    const path = `${account.user_id}/${msg.id.replace(/[^A-Za-z0-9_.=-]/g, "_")}.${MIME_TO_EXT[mime] || "bin"}`;
    const { error: upErr } = await db.storage.from("inbox-media").upload(path, bytes, { contentType: mime, upsert: true });
    if (upErr) {
      console.error("cloud media upload failed", upErr);
      return;
    }
    const { data: urlData } = db.storage.from("inbox-media").getPublicUrl(path);
    if (urlData?.publicUrl) await db.from("inbox_messages").update({ media_url: urlData.publicUrl }).eq("id", savedId);
  } catch (err) {
    console.error("storeCloudMedia error", err);
  }
}

async function saveMessage(db: any, account: any, msg: any, receivedAt: string) {
  const userId = account.user_id;
  const instanceId = account.instance_id;
  const outbound = msg.direction === "outbound";
  const contact = msg.contact;
  if (!contact) return;

  // 1. Conversa: mesmo número nesta conexão; senão qualquer conversa da conta com o mesmo número.
  let { data: conversation } = await db.from("inbox_conversations").select("*")
    .eq("user_id", userId).eq("instance_id", instanceId).eq("contact_number", contact)
    .order("updated_at", { ascending: false }).limit(1).maybeSingle();
  if (!conversation) {
    const key = whatsappMatchKey(contact);
    const { data: all } = await db.from("inbox_conversations").select("*")
      .eq("user_id", userId).order("updated_at", { ascending: false });
    conversation = (all || []).find((c: any) => key && whatsappMatchKey(c.contact_number) === key) ?? null;
    // A conversa passa a responder pelo número oficial, já que o cliente escreveu nele.
    if (conversation && !outbound && conversation.instance_id !== instanceId) {
      await db.from("inbox_conversations").update({ instance_id: instanceId }).eq("id", conversation.id);
      conversation.instance_id = instanceId;
    }
  }

  if (conversation && conversation.status === "closed" && !outbound) {
    if (conversation.lead_id) {
      await db.from("inbox_conversations").update({ status: "open" }).eq("id", conversation.id);
      conversation.status = "open";
    } else {
      conversation = null;
    }
  }

  const preview = msg.body || (msg.type !== "text" ? `[${msg.type}]` : "");
  if (!conversation) {
    const { data: created, error } = await db.from("inbox_conversations").insert({
      user_id: userId, contact_number: contact, contact_name: msg.contactName || contact,
      contact_jid: `${contact}@s.whatsapp.net`, is_group: false, status: "open",
      last_message: preview, unread_count: outbound ? 0 : 1, instance_id: instanceId,
    }).select().single();
    if (error) throw error;
    conversation = created;
  } else {
    const updates: Record<string, unknown> = {
      last_message: preview,
      unread_count: outbound ? 0 : (conversation.unread_count || 0) + 1,
      updated_at: new Date().toISOString(),
    };
    if (msg.contactName && (!conversation.contact_name || conversation.contact_name === conversation.contact_number)) {
      updates.contact_name = msg.contactName;
    }
    await db.from("inbox_conversations").update(updates).eq("id", conversation.id);
  }

  // Lead que veio de anúncio de clique para o WhatsApp: guarda o clique para o envio à Meta.
  if (!outbound && msg.adReferral && msg.adReferral.ctwaClid !== conversation.ad_ctwa_clid) {
    const adCols = adReferralColumns(msg.adReferral, msg.timestamp ?? receivedAt);
    await db.from("inbox_conversations").update(adCols).eq("id", conversation.id);
    Object.assign(conversation, adCols);
  }

  // 2. Mensagem, sem duplicar (a Meta pode reenviar o mesmo evento).
  const { data: existing } = await db.from("inbox_messages").select("id").eq("whatsapp_message_id", msg.id).maybeSingle();
  if (existing) return;
  const { data: saved, error: msgErr } = await db.from("inbox_messages").insert({
    conversation_id: conversation.id, user_id: userId, body: msg.body || null,
    direction: msg.direction, whatsapp_message_id: msg.id,
    timestamp: msg.timestamp ?? receivedAt, created_at: receivedAt, read: outbound,
    type: msg.type, media_url: null, media_mime_type: msg.mimeType, media_filename: msg.filename,
  }).select().single();
  if (msgErr) {
    if (msgErr.code === "23505") return;
    throw msgErr;
  }
  if (msg.mediaId && saved?.id) runInBackground(storeCloudMedia(db, account, msg, saved.id));
  if (outbound) {
    // Alguém da equipe respondeu pelo celular: a IA para nesta conversa.
    if (conversation.ai_enabled === true) {
      await db.from("inbox_conversations").update({ ai_enabled: false }).eq("id", conversation.id);
    }
    return;
  }

  await db.from("whatsapp_cloud_accounts").update({ last_inbound_at: receivedAt }).eq("instance_id", instanceId);

  // 3. Lead: vincula a um lead existente pelo número; senão, cria se bater um gatilho ativo.
  if (!conversation.lead_id) {
    const { data: leads } = await db.from("leads").select("id, whatsapp").eq("user_id", userId).is("deleted_at", null);
    const key = whatsappMatchKey(contact);
    const lead = key ? (leads || []).find((l: any) => whatsappMatchKey(l.whatsapp) === key) : null;
    if (lead) {
      await db.from("inbox_conversations").update({ lead_id: lead.id }).eq("id", conversation.id);
      conversation.lead_id = lead.id;
    }
  }
  if (!conversation.lead_id) {
    const { data: triggers } = await db.from("inbox_triggers").select("keyword, origem, subcanal, campanha")
      .eq("user_id", userId).eq("active", true);
    const lower = String(msg.body || "").toLowerCase();
    const matched = (triggers ?? []).filter((t: any) => t.keyword && lower.includes(t.keyword.toLowerCase()))
      .sort((a: any, b: any) => b.keyword.length - a.keyword.length)[0];
    if (matched) {
      const todaySP = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
      const { data: lead } = await db.from("leads").insert({
        nome: conversation.contact_name || `Lead ${contact}`, whatsapp: contact, status: "Novo Lead",
        origem: matched.origem || "Tráfego Pago", subcanal: matched.subcanal || null, campanha: matched.campanha || null,
        data_contato: todaySP, user_id: userId, created_via: "inbox_auto",
      }).select().single();
      if (lead) await db.from("inbox_conversations").update({ lead_id: lead.id }).eq("id", conversation.id);
    }
  }

  // 4. IA conversacional (OpenAI). Fase de teste: só contas de administrador.
  const { data: aiCfg } = await db.from("ai_config")
    .select("is_active, ai_trigger_enabled, ai_trigger_keywords").eq("user_id", userId).maybeSingle();
  if (!aiCfg?.is_active) return;
  const { data: ownerIsAdmin } = await db.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (ownerIsAdmin !== true) return;
  const decision = decideAiStart(aiCfg, conversation, msg.body);
  console.log(`IA conv ${conversation.id}: ${decision.reason}`);
  if (!decision.reply) return;
  if (decision.enable) {
    await db.from("inbox_conversations").update({ ai_enabled: true }).eq("id", conversation.id);
  }
  runInBackground(
    fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/ai-reply`, {
      method: "POST",
      headers: { Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ conversation_id: conversation.id }),
    }).catch((err) => console.error("ai-reply trigger error", err)),
  );
}

Deno.serve(async (req) => {
  const url = new URL(req.url);

  if (req.method === "GET") {
    const expected = Deno.env.get("WHATSAPP_CLOUD_VERIFY_TOKEN");
    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token");
    const challenge = url.searchParams.get("hub.challenge") ?? "";
    if (expected && mode === "subscribe" && token === expected) {
      return new Response(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
    }
    return new Response("forbidden", { status: 403 });
  }
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });

  const rawBody = await req.text();
  const valid = await isValidMetaSignature(rawBody, req.headers.get("X-Hub-Signature-256"), Deno.env.get("WHATSAPP_APP_SECRET")?.trim());
  if (!valid) {
    console.warn("whatsapp-cloud-webhook: assinatura ausente ou inválida, ignorado");
    return new Response(JSON.stringify({ error: "invalid_signature" }), { status: 401, headers: { "Content-Type": "application/json" } });
  }

  let payload: any;
  try { payload = JSON.parse(rawBody); } catch { return ok({ success: true, ignored: "invalid_json" }); }
  const parsed = parseCloudWebhook(payload);
  if (!parsed.messages.length && !parsed.statuses.length) return ok({ success: true, ignored: parsed.ignoredFields });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const receivedAt = new Date().toISOString();
  const phoneIds = [...new Set([...parsed.messages, ...parsed.statuses].map((m) => m.phoneNumberId).filter(Boolean))];
  const { data: accounts, error } = await db.from("whatsapp_cloud_accounts")
    .select("instance_id, user_id, phone_number_id, access_token").in("phone_number_id", phoneIds);
  if (error) {
    console.error("whatsapp-cloud-webhook: falha ao ler contas", error);
    return new Response(JSON.stringify({ error: "db_unavailable" }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
  const byPhone = new Map((accounts ?? []).map((a: any) => [a.phone_number_id, a]));

  for (const account of byPhone.values()) {
    await db.from("webhook_logs").insert({
      instance_key: `cloud:${account.phone_number_id}`, event: "cloud.webhook", user_id: account.user_id,
      payload: {
        messages: parsed.messages.filter((m) => m.phoneNumberId === account.phone_number_id).map((m) => ({ id: m.id, direction: m.direction, type: m.type })),
        statuses: parsed.statuses.filter((s) => s.phoneNumberId === account.phone_number_id),
      },
    });
  }

  for (const msg of parsed.messages) {
    const account = byPhone.get(msg.phoneNumberId);
    if (!account) continue;
    await saveMessage(db, account, msg, receivedAt);
  }
  for (const st of parsed.statuses) {
    if (st.status === "failed") console.warn("cloud_message_failed", st);
  }
  return ok({ success: true, saved: parsed.messages.filter((m) => byPhone.has(m.phoneNumberId)).length });
});
