// @ts-nocheck
import { createClient } from "npm:@supabase/supabase-js@2";
import { whatsappSentAt } from "../_shared/whatsapp-time.ts";
import { buildQrDataUrl } from "../_shared/qrcode.ts";
import { declaredFileLength, isOverMediaLimit, mediaLimitBytes, overLimitBody } from "../_shared/media-limits.ts";
import { adReferralColumns, extractEvolutionAdReferral } from "../_shared/meta-conversions.ts";

// Media is fetched after Evolution already got its 200, so a slow download never
// holds up the next messages. Still capped so a stuck download frees the worker.
const MEDIA_DOWNLOAD_TIMEOUT_MS = 20_000;

type MediaResult = { url: string | null; overLimit: boolean };

const runInBackground = (job: Promise<unknown>) => {
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(job);
};

const normalizeWhatsApp = (value: string | null | undefined) => String(value || "").replace(/\D/g, "");

// Canonical key to compare two WhatsApp numbers regardless of formatting/DDI.
// Strips non-digits, drops a leading "55" if present, keeps last 11 digits.
const whatsappMatchKey = (value: string | null | undefined) => {
  let d = String(value || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("55") && d.length > 11) d = d.slice(2);
  if (d.length > 11) d = d.slice(-11);
  // Brazil mobile fallback: collapse 11-digit mobile (DDD+9+8) into 10-digit (DDD+8)
  if (d.length === 11 && d[2] === "9") {
    d = d.slice(0, 2) + d.slice(3);
  }
  return d;
};

// Lowercase + strip accents (ç→c, á→a) for robust keyword matching
const COMBINING_MARKS = new RegExp("[\\u0300-\\u036f]", "g");
const normalizeText = (value: string | null | undefined) =>
  String(value || "").normalize("NFD").replace(COMBINING_MARKS, "").toLowerCase().trim();

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg", "image/jpg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif",
  "video/mp4": "mp4", "video/ogg": "ogv", "video/webm": "webm",
  "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/webm": "weba",
  "application/pdf": "pdf",
};

function findBase64InPayload(payload: any): string | null {
  if (!payload) return null;
  if (typeof payload === "string" && payload.length > 200 && /^[A-Za-z0-9+/=\s]+$/.test(payload.slice(0, 200))) {
    return payload;
  }
  if (typeof payload !== "object") return null;
  // Common locations
  const candidates = [
    payload.base64,
    typeof payload.media === "string" ? payload.media : payload.media?.base64,
    payload.data?.base64,
    payload.imageMessage?.base64,
    payload.videoMessage?.base64,
    payload.audioMessage?.base64,
    payload.documentMessage?.base64,
    payload.stickerMessage?.base64,
    payload.message?.base64,
    payload.message?.imageMessage?.base64,
    payload.message?.videoMessage?.base64,
    payload.message?.audioMessage?.base64,
    payload.message?.documentMessage?.base64,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.length > 500) return c;
  }
  return null;
}

// Detect actual file type from binary signature (magic bytes)
function detectMimeFromBytes(bytes: Uint8Array): string | null {
  if (bytes.length < 4) return null;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) return "image/jpeg";
  // PNG: 89 50 4E 47
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) return "image/png";
  // GIF: 47 49 46 38
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return "image/gif";
  // WEBP: 52 49 46 46 ... 57 45 42 50
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes.length > 11 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image/webp";
  // PDF: 25 50 44 46
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return "application/pdf";
  // MP4 / quicktime: bytes 4-7 = "ftyp"
  if (bytes.length > 7 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) return "video/mp4";
  // OGG: 4F 67 67 53
  if (bytes[0] === 0x4F && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) return "audio/ogg";
  // MP3: ID3 tag or FF Fx frame sync
  if ((bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) ||
      (bytes[0] === 0xFF && (bytes[1] & 0xE0) === 0xE0)) return "audio/mpeg";
  // RIFF (WAV)
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes.length > 11 && bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45) return "audio/wav";
  return null;
}

async function uploadBase64ToStorage(
  supabase: ReturnType<typeof createClient>,
  rawBase64: string,
  userId: string,
  whatsappMsgId: string,
  mimeType: string | null,
  maxBytes: number
): Promise<MediaResult> {
  try {
    const matches = rawBase64.match(/^data:([^;]+);base64,(.+)$/s);
    const hintedMime = matches?.[1] || mimeType || "application/octet-stream";
    // Strip whitespace/newlines that some APIs add
    const b64 = (matches?.[2] || rawBase64).replace(/\s+/g, "");
    const approxBytes = Math.floor((b64.length * 3) / 4);
    if (approxBytes > maxBytes) {
      console.log(`media_over_limit after download: ${approxBytes} bytes > ${maxBytes}`);
      return { url: null, overLimit: true };
    }

    let binary: string;
    try {
      binary = atob(b64);
    } catch (err) {
      console.error("Invalid base64 (atob failed):", err);
      return { url: null, overLimit: false };
    }
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

    // Validate: detect actual file type from magic bytes
    const detectedMime = detectMimeFromBytes(bytes);
    if (!detectedMime) {
      console.error(
        `Base64 decoded ${bytes.length} bytes but no valid magic bytes detected. ` +
        `First 16 bytes (hex): ${Array.from(bytes.slice(0, 16)).map(b => b.toString(16).padStart(2, "0")).join(" ")}. ` +
        `Hinted MIME was: ${hintedMime}. ` +
        `This usually means we got encrypted WhatsApp bytes — webhookBase64:true must be enabled on the Evolution webhook.`
      );
      return { url: null, overLimit: false };
    }
    if (hintedMime && hintedMime !== detectedMime && !hintedMime.startsWith("application/octet-stream")) {
      console.log(`MIME hint "${hintedMime}" differs from detected "${detectedMime}" — using detected.`);
    }

    const finalMime = detectedMime;
    const ext = MIME_TO_EXT[finalMime] || "bin";
    const path = `${userId}/${whatsappMsgId}.${ext}`;

    const { error: uploadErr } = await supabase.storage
      .from("inbox-media")
      .upload(path, bytes, { contentType: finalMime, upsert: true });
    if (uploadErr) {
      console.error("Storage upload error:", uploadErr);
      return { url: null, overLimit: false };
    }

    const { data: urlData } = supabase.storage.from("inbox-media").getPublicUrl(path);
    return { url: urlData?.publicUrl || null, overLimit: false };
  } catch (err) {
    console.error("uploadBase64ToStorage error:", err);
    return { url: null, overLimit: false };
  }
}

async function downloadAndStoreMedia(
  supabase: ReturnType<typeof createClient>,
  instanceName: string,
  fullPayload: any,
  msgKey: any,
  msgContent: any,
  userId: string,
  whatsappMsgId: string,
  mimeType: string | null,
  maxBytes: number
): Promise<MediaResult> {
  // 1) Try base64 directly from the webhook payload (when webhookBase64: true)
  const directB64 =
    findBase64InPayload(msgContent) ||
    findBase64InPayload(fullPayload?.data) ||
    findBase64InPayload(fullPayload);
  if (directB64) {
    console.log(`Found direct base64 in webhook payload (${directB64.length} chars)`);
    const result = await uploadBase64ToStorage(supabase, directB64, userId, whatsappMsgId, mimeType, maxBytes);
    if (result.url || result.overLimit) {
      if (result.url) console.log("Stored media from direct base64:", result.url);
      return result;
    }
  } else {
    const dataKeys = Object.keys(fullPayload?.data || {}).join(",");
    const msgKeys = Object.keys(msgContent || {}).join(",");
    console.log(`No direct base64 in payload. data keys: [${dataKeys}], message keys: [${msgKeys}]. webhookBase64 may be disabled — falling back to API.`);
  }

  // 2) Fall back to Evolution API — try a few request shapes/endpoints
  try {
    const { data: settingsRow } = await supabase
      .from("app_settings").select("value").eq("key", "evolution").maybeSingle();
    const settings: any = settingsRow?.value || {};
    const baseUrl = (settings.base_url || Deno.env.get("EVOLUTION_API_URL") || "").replace(/\/+$/, "");
    const apiKey = settings.api_key || Deno.env.get("EVOLUTION_API_KEY");
    if (!baseUrl || !apiKey) {
      console.error("Evolution API not configured for media download");
      return { url: null, overLimit: false };
    }

    const attempts: { endpoint: string; body: any }[] = [
      // Evolution v2 — official shape
      { endpoint: `/chat/getBase64FromMediaMessage/${instanceName}`,
        body: { message: { key: msgKey, message: msgContent }, convertToMp4: false } },
      // Some versions accept the message flat
      { endpoint: `/chat/getBase64FromMediaMessage/${instanceName}`,
        body: { key: msgKey, message: msgContent } },
    ];

    for (const att of attempts) {
      const resp = await fetch(`${baseUrl}${att.endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "apikey": apiKey },
        body: JSON.stringify(att.body),
        signal: AbortSignal.timeout(MEDIA_DOWNLOAD_TIMEOUT_MS),
      });
      const text = await resp.text();
      if (!resp.ok) {
        console.error(`getBase64 attempt failed (${resp.status}):`, text.slice(0, 300));
        continue;
      }
      let result: any;
      try { result = JSON.parse(text); } catch { continue; }
      const raw = findBase64InPayload(result);
      if (!raw) {
        console.error("getBase64 returned no base64. Response keys:", Object.keys(result || {}).join(","));
        continue;
      }
      const stored = await uploadBase64ToStorage(supabase, raw, userId, whatsappMsgId, mimeType, maxBytes);
      if (stored.url || stored.overLimit) {
        if (stored.url) console.log("Stored media from API base64:", stored.url);
        return stored;
      }
    }
    return { url: null, overLimit: false };
  } catch (err) {
    console.error("downloadAndStoreMedia API path error:", err);
    return { url: null, overLimit: false };
  }
}

// Guarda o evento no log sem o conteúdo pesado (base64 de mídia, miniaturas),
// que era quase todo o tamanho da tabela webhook_logs.
function compactLogPayload(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return value.length > 2000 ? `[omitido: ${value.length} caracteres]` : value;
  if (!value || typeof value !== "object" || depth > 12) return value;
  if (Array.isArray(value)) return value.map((v) => compactLogPayload(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = /^(base64|jpegThumbnail|thumbnail)$/i.test(k) && typeof v === "string" ? "[omitido]" : compactLogPayload(v, depth + 1);
  }
  return out;
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const receivedAt = new Date().toISOString();
  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Verificação de origem: a URL do webhook carrega ?secret=... (configurada pelo manage-evolution).
    // Com EVOLUTION_WEBHOOK_ENFORCE = "true", chamadas sem o segredo correto são ignoradas.
    // Sempre responde 200 para não travar a fila da Evolution.
    const expectedSecret = Deno.env.get("EVOLUTION_WEBHOOK_SECRET");
    if (expectedSecret) {
      const provided = new URL(req.url).searchParams.get("secret") ?? "";
      const valid = provided.length === expectedSecret.length &&
        [...provided].reduce((d, c, i) => d | (c.charCodeAt(0) ^ expectedSecret.charCodeAt(i)), 0) === 0;
      if (!valid) {
        const enforce = Deno.env.get("EVOLUTION_WEBHOOK_ENFORCE") === "true";
        console.warn(`evolution-webhook: chamada sem segredo válido (${provided ? "segredo incorreto" : "sem segredo"})${enforce ? ", ignorada" : ""}`);
        if (enforce || provided) {
          return new Response(JSON.stringify({ success: true, ignored: "invalid_secret" }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }
    }

    const payload = await req.json();
    const rawEvent: string = payload.event || "";
    // Normalize event: "MESSAGES_UPSERT" / "messages.upsert" → "messages.upsert"
    const event = rawEvent.toLowerCase().replace(/_/g, ".");
    const data = payload.data;
    const instanceName = payload.instance || payload.instanceName;
    console.log("Webhook received:", { event, instanceName });

    // Find the user_id associated with this instance
    // Procura primeiro pela chave da Evolution (única); o nome pode se repetir entre contas.
    let instanceData: { id: string; user_id: string } | null = null;
    if (instanceName) {
      const { data: byKey } = await supabase
        .from("whatsapp_instances")
        .select("id, user_id")
        .eq("instance_key", instanceName)
        .maybeSingle();
      instanceData = byKey;
      if (!instanceData) {
        const { data: byName } = await supabase
          .from("whatsapp_instances")
          .select("id, user_id")
          .eq("name", instanceName)
          .limit(2);
        // Só aceita pelo nome quando ele é único; com nome repetido não dá para saber a conta.
        if (byName && byName.length === 1) instanceData = byName[0];
      }
    }

    const userId = instanceData?.user_id;
    const instanceId = instanceData?.id;
    if (!userId) {
      // Answer 200 so Evolution does not retry events of WhatsApps that belong to no CRM account.
      console.warn(`Ignoring event for unknown instance: ${instanceName}`);
      return new Response(JSON.stringify({ success: true, ignored: "unknown_instance" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Log the webhook
    await supabase.from("webhook_logs").insert({
      instance_key: instanceName,
      event,
      payload: compactLogPayload(payload),
      user_id: userId
    });

    if (event === "messages.upsert") {
      const message = data.message;
      const key = data.key;
      const sentAt = whatsappSentAt(data.messageTimestamp, Date.parse(receivedAt));
      console.log("whatsapp_delivery_timing", {
        instance_id: instanceId, message_id: key?.id ?? null,
        sent_at: sentAt, received_at: receivedAt,
        delay_seconds: sentAt ? Math.round((Date.parse(receivedAt) - Date.parse(sentAt)) / 1000) : null,
      });
      const remoteJid = key.remoteJid;
      const isGroup = remoteJid.endsWith("@g.us");

      // A contact can have two identities: the phone-number JID (@s.whatsapp.net)
      // and the LID (@lid). Collect both from every field WhatsApp may use, so we
      // can match the same person regardless of which identity a message arrives on.
      let pnJid: string | null = null;
      let lidJid: string | null = null;
      const classifyJid = (j: string | null | undefined) => {
        if (!j || typeof j !== "string") return;
        if (j.endsWith("@s.whatsapp.net") && !pnJid) pnJid = j;
        else if (j.endsWith("@lid") && !lidJid) lidJid = j;
      };
      classifyJid(remoteJid);
      classifyJid(key.remoteJidAlt);
      classifyJid(key.senderPn);
      classifyJid(data.senderPn);
      classifyJid(data.key?.remoteJidAlt);

      const pnDigits = pnJid ? normalizeWhatsApp(String(pnJid).split("@")[0]) : null;
      const lidDigits = lidJid ? normalizeWhatsApp(String(lidJid).split("@")[0]) : null;
      // Canonical number for display/lead-matching: prefer the real phone number
      const whatsapp = pnDigits || lidDigits || normalizeWhatsApp(remoteJid.split("@")[0]);
      // Best JID to reply to: real phone JID when known, else the LID
      const contactJid = pnJid || lidJid || remoteJid;

      console.log(`[lid] remoteJid=${remoteJid}, remoteJidAlt=${key.remoteJidAlt}, senderPn=${key.senderPn}, pnDigits=${pnDigits}, lidDigits=${lidDigits}, canonical=${whatsapp}`);

      if (isGroup) {
        console.log("Skipping group message:", remoteJid);
        return new Response(JSON.stringify({ success: true, message: "Group message ignored" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }
      
      // pushName is the SENDER's name. For messages we send (fromMe), that's our own
      // name, not the contact's — so only trust it for inbound messages.
      const pushName = (!key.fromMe && data.pushName) ? data.pushName : "";

      // 1. Determine message content
      // Unwrap containers that hide the real payload (ephemeral / view-once / etc.)
      const realMessage =
        message?.ephemeralMessage?.message ??
        message?.viewOnceMessage?.message ??
        message?.viewOnceMessageV2?.message ??
        message?.viewOnceMessageV2Extension?.message ??
        message?.documentWithCaptionMessage?.message ??
        message ?? {};

      let type = "text";
      let content = "";
      let mediaUrl: string | null = null;
      let mediaMimeType: string | null = null;
      let mediaFilename: string | null = null;
      if (realMessage.conversation) content = realMessage.conversation;
      else if (realMessage.extendedTextMessage) content = realMessage.extendedTextMessage.text;
      else if (realMessage.imageMessage) {
        type = "image";
        content = realMessage.imageMessage.caption || "";
        mediaMimeType = realMessage.imageMessage.mimetype || "image/jpeg";
        mediaUrl = realMessage.imageMessage.url || null;
      }
      else if (realMessage.audioMessage) {
        type = "audio";
        mediaMimeType = realMessage.audioMessage.mimetype || "audio/ogg";
        mediaUrl = realMessage.audioMessage.url || null;
      }
      else if (realMessage.videoMessage) {
        type = "video";
        content = realMessage.videoMessage.caption || "";
        mediaMimeType = realMessage.videoMessage.mimetype || "video/mp4";
        mediaUrl = realMessage.videoMessage.url || null;
      }
      else if (realMessage.documentMessage) {
        type = "document";
        content = realMessage.documentMessage.caption || realMessage.documentMessage.fileName || "";
        mediaMimeType = realMessage.documentMessage.mimetype || null;
        mediaFilename = realMessage.documentMessage.fileName || null;
        mediaUrl = realMessage.documentMessage.url || null;
      }
      else if (realMessage.stickerMessage) {
        type = "image";
        mediaUrl = realMessage.stickerMessage.url || null;
        mediaMimeType = realMessage.stickerMessage.mimetype || "image/webp";
      }
      else if (realMessage.reactionMessage) {
        type = "text";
        const emoji = realMessage.reactionMessage.text || "";
        content = emoji ? `Reagiu: ${emoji}` : "Removeu reação";
      }

      // Heavy inbound media is not downloaded: save a notice so the chat still shows it.
      const mediaCaption = content;
      let mediaOverLimit = false;
      if (type !== "text" && !key.fromMe) {
        const mediaNode = realMessage.imageMessage || realMessage.videoMessage || realMessage.audioMessage ||
          realMessage.documentMessage || realMessage.stickerMessage;
        const declaredBytes = declaredFileLength(mediaNode?.fileLength);
        if (isOverMediaLimit(type, mediaMimeType, declaredBytes)) {
          mediaOverLimit = true;
          content = overLimitBody(type, mediaMimeType, mediaCaption);
          console.log("media_over_limit", { message_id: key.id, type, mime: mediaMimeType, bytes: declaredBytes });
        }
      }

      // 2. Find or create inbox conversation.
      // Match by ANY known identifier (phone digits or LID) against contact_number/contact_lid,
      // so the same person isn't split into two conversations across their PN and @lid identities.
      const knownIds = [pnDigits, lidDigits, whatsapp].filter((v, i, a) => v && a.indexOf(v) === i) as string[];
      const orFilter = knownIds
        .flatMap((id) => [`contact_number.eq.${id}`, `contact_lid.eq.${id}`])
        .join(",");
      // First try exact identifier match on this instance (fast path)
      let { data: conversation } = await supabase
        .from("inbox_conversations")
        .select("*")
        .eq("user_id", userId)
        .eq("instance_id", instanceId)
        .or(orFilter)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      // Fallback: fuzzy match by canonical key across ALL conversations of this user
      // (handles conversations created via lead chat without instance_id, and the
      //  Brazil "missing 9th digit" case).
      if (!conversation) {
        const inboundKey = whatsappMatchKey(whatsapp);
        if (inboundKey) {
          const { data: allConvs } = await supabase
            .from("inbox_conversations")
            .select("*")
            .eq("user_id", userId)
            .order("updated_at", { ascending: false });
          const match = (allConvs || []).find(
            (c: any) => whatsappMatchKey(c.contact_number) === inboundKey
          );
          if (match) {
            conversation = match;
            // Adopt the instance if the existing conversation had none
            if (!match.instance_id && instanceId) {
              await supabase
                .from("inbox_conversations")
                .update({ instance_id: instanceId })
                .eq("id", match.id);
              conversation.instance_id = instanceId;
            }
          }
        }
      }

      // If conversation is closed and a new inbound message arrives, create a new ticket
      // EXCEPT when it's linked to a lead — in that case reopen instead of duplicating.
      if (conversation && conversation.status === 'closed' && !key.fromMe) {
        if (conversation.lead_id) {
          await supabase
            .from("inbox_conversations")
            .update({ status: 'open' })
            .eq("id", conversation.id);
          conversation.status = 'open';
        } else {
          conversation = null;
        }
      }

      if (!conversation) {
        const { data: newConv, error: convError } = await supabase
          .from("inbox_conversations")
          .insert({
            user_id: userId,
            contact_number: whatsapp,
            contact_lid: lidDigits,
            contact_name: pushName || whatsapp,
            contact_jid: contactJid,
            is_group: isGroup,
            status: 'open',
            last_message: content,
            unread_count: key.fromMe ? 0 : 1,
            instance_id: instanceId
          })
          .select()
          .single();
        if (convError) throw convError;
        conversation = newConv;
      } else {
        // Update existing conversation
        const updates: Record<string, unknown> = {
          last_message: content,
          unread_count: key.fromMe ? 0 : (conversation.unread_count || 0) + 1,
          updated_at: new Date().toISOString()
        };
        // Backfill the real phone number once we learn it (was keyed by LID before)
        if (pnDigits && conversation.contact_number !== pnDigits) {
          updates.contact_number = pnDigits;
        }
        // Record the LID so future LID-keyed messages match this same conversation
        if (lidDigits && conversation.contact_lid !== lidDigits) {
          updates.contact_lid = lidDigits;
        }
        // Keep the exact reply-to JID up to date (prefer real phone JID)
        if (contactJid && conversation.contact_jid !== contactJid) {
          updates.contact_jid = contactJid;
        }
        // Backfill the real contact name once the contact replies (when we only have the number)
        if (pushName && (!conversation.contact_name || conversation.contact_name === conversation.contact_number)) {
          updates.contact_name = pushName;
        }
        await supabase
          .from("inbox_conversations")
          .update(updates)
          .eq("id", conversation.id);
      }

      // Lead que veio de anúncio de clique para o WhatsApp: guarda o clique (ctwa_clid) na conversa,
      // para o CRM avisar a Meta quando o lead for qualificado (meta-conversions).
      if (!key.fromMe && !isGroup) {
        const adRef = extractEvolutionAdReferral(data);
        if (adRef && adRef.ctwaClid !== conversation.ad_ctwa_clid) {
          const adCols = adReferralColumns(adRef, sentAt ?? receivedAt);
          await supabase.from("inbox_conversations").update(adCols).eq("id", conversation.id);
          Object.assign(conversation, adCols);
        }
      }

      // 3. Download inbound media and store permanently in Supabase Storage
      // (the WhatsApp CDN URL is encrypted and short-lived — useless for display)
      // Inbound media is downloaded in the background after the message is saved.
      const needsMediaDownload = type !== "text" && !key.fromMe && !mediaOverLimit;
      const resolvedMediaUrl: string | null = key.fromMe ? mediaUrl : null;
      let insertedFresh = false;

      // 4. Save message to inbox_messages
      // Idempotent save: Evolution echoes outbound messages back via webhook,
      // and the client also inserts a row when sending from the CRM. Dedupe so
      // we never end up with two rows for the same message.
      let savedMsg: any = null;
      {
        // (a) Already saved this WA message id? Nothing to do.
        if (key.id) {
          const { data: existing } = await supabase
            .from("inbox_messages")
            .select("id")
            .eq("whatsapp_message_id", key.id)
            .maybeSingle();
          if (existing) {
            savedMsg = existing;
          }
        }

        // (b) For outbound (fromMe), look for a recent client-inserted row
        // with same body but no whatsapp_message_id and adopt it.
        if (!savedMsg && key.fromMe) {
          const sinceIso = new Date(Date.now() - 60_000).toISOString();
          const { data: pending } = await supabase
            .from("inbox_messages")
            .select("id, body")
            .eq("conversation_id", conversation.id)
            .eq("direction", "outbound")
            .is("whatsapp_message_id", null)
            .gte("timestamp", sinceIso)
            .order("timestamp", { ascending: false })
            .limit(5);
          const target = (pending || []).find(
            (r: any) => (r.body || "") === (content || ""),
          );
          if (target) {
            const { data: updated } = await supabase
              .from("inbox_messages")
              .update({
                whatsapp_message_id: key.id,
                ...(sentAt ? { timestamp: sentAt } : {}),
                media_url: resolvedMediaUrl,
                media_mime_type: mediaMimeType,
                media_filename: mediaFilename,
              })
              .eq("id", target.id)
              .select()
              .single();
            savedMsg = updated;
          }
        }

        // (c) Otherwise insert fresh.
        if (!savedMsg) {
          const { data: inserted, error: msgError } = await supabase
            .from("inbox_messages")
            .insert({
              conversation_id: conversation.id,
              user_id: userId,
              body: content || null,
              direction: key.fromMe ? 'outbound' : 'inbound',
              whatsapp_message_id: key.id,
              timestamp: sentAt ?? receivedAt,
              created_at: receivedAt,
              read: key.fromMe,
              type,
              media_url: resolvedMediaUrl,
              media_mime_type: mediaMimeType,
              media_filename: mediaFilename,
            })
            .select()
            .single();
          if (msgError) {
            // Unique violation on whatsapp_message_id = a concurrent insert
            // already saved this message; treat as success.
            if ((msgError as any).code !== "23505") throw msgError;
          } else {
            savedMsg = inserted;
            insertedFresh = true;
          }
        }
      }

      if (needsMediaDownload && insertedFresh && savedMsg?.id) {
        const savedId = savedMsg.id;
        const maxBytes = mediaLimitBytes(type, mediaMimeType);
        runInBackground((async () => {
          console.log(`Processing inbound ${type} media for msg ${key.id}, mime=${mediaMimeType}, limit=${maxBytes}`);
          const result = await downloadAndStoreMedia(
            supabase, instanceName, payload, key, message, userId, key.id || crypto.randomUUID(), mediaMimeType, maxBytes
          );
          if (result.url) {
            await supabase.from("inbox_messages").update({ media_url: result.url }).eq("id", savedId);
          } else if (result.overLimit) {
            await supabase.from("inbox_messages")
              .update({ body: overLimitBody(type, mediaMimeType, mediaCaption) })
              .eq("id", savedId);
          } else {
            console.error(`Failed to store ${type} media for msg ${key.id} — kept with null URL`);
          }
        })().catch((err) => console.error("background media error:", err)));
      }

      // 5. Trigger logic for new inbound messages
      console.log(`[v2-keyword] Inbound check: fromMe=${key.fromMe}, isGroup=${isGroup}, convStatus=${conversation.status}, content="${content}"`);
      if (!key.fromMe && !isGroup) {
        // A. SEMPRE tenta vincular a conversa a um lead já existente (por número),
        //    mesmo sem palavra-chave — assim, se o lead já está no CRM, a mensagem
        //    cai dentro do mesmo lead em vez de ficar solta ou duplicar.
        if (!conversation.lead_id) {
          const { data: existingLeads } = await supabase
            .from("leads")
            .select("id, whatsapp")
            .eq("user_id", userId)
            .is("deleted_at", null);

          const inboundKey = whatsappMatchKey(whatsapp);
          const existingLead = inboundKey
            ? existingLeads?.find((lead) => whatsappMatchKey(lead.whatsapp) === inboundKey)
            : undefined;

          if (existingLead) {
            await supabase.from("inbox_conversations").update({ lead_id: existingLead.id }).eq("id", conversation.id);
            conversation.lead_id = existingLead.id;
          }
        }

        // B. Check for triggers → cria lead novo (Novo Lead) só se ainda não há
        //    lead vinculado (não existe um lead com esse número).
        const { data: triggers } = await supabase
          .from("inbox_triggers")
          .select("keyword, origem, subcanal, campanha")
          .eq("user_id", userId)
          .eq("active", true);

        // Se mais de uma frase bater, vale a mais longa (a mais específica).
        const lowerContent = content.toLowerCase();
        const matchedTrigger = (triggers ?? []).filter(t => t.keyword && lowerContent.includes(t.keyword.toLowerCase())).sort((a, b) => b.keyword.length - a.keyword.length)[0];

        if (matchedTrigger && !conversation.lead_id) {
          // Today's date in São Paulo timezone (YYYY-MM-DD)
          const todaySP = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
          const { data: lead } = await supabase
            .from("leads")
            .insert({
              nome: conversation.contact_name || `Lead ${whatsapp}`,
              whatsapp: whatsapp,
              status: "Novo Lead",
              origem: matchedTrigger.origem || "Tráfego Pago",
              subcanal: matchedTrigger.subcanal || null,
              campanha: matchedTrigger.campanha || null,
              data_contato: todaySP,
              user_id: userId,
              created_via: "inbox_auto"
            })
            .select()
            .single();
          if (lead) {
            await supabase.from("inbox_conversations").update({ lead_id: lead.id }).eq("id", conversation.id);
            conversation.lead_id = lead.id;
          }
        }

        // B. IA conversacional DESATIVADA (Sprint 02).
        // ATENÇÃO: trocar AI_CONVERSATIONAL_ENABLED para true NÃO basta para reativar.
        // Desde a Sprint 02, conversas novas nascem com status 'open' (não 'pending_ai'),
        // e a condição abaixo só dispara para 'pending_ai'. Uma reativação futura exige revisar:
        //   1) o status inicial das conversas criadas neste webhook;
        //   2) a condição de disparo da IA abaixo;
        //   3) a interface do Inbox/Lead (botões e abas de IA foram removidos), se necessário.
        const AI_CONVERSATIONAL_ENABLED = false;
        if (AI_CONVERSATIONAL_ENABLED && conversation.status === 'pending_ai') {
          const { data: aiCfg } = await supabase
            .from("ai_config")
            .select("is_active, ai_trigger_enabled, ai_trigger_keywords")
            .eq("user_id", userId)
            .maybeSingle();

          // AI replies when: globally active, OR already enabled for this conversation
          let shouldReply = aiCfg?.is_active === true || conversation.ai_enabled === true;

          console.log(
            `AI trigger eval: is_active=${aiCfg?.is_active}, trigger_enabled=${aiCfg?.ai_trigger_enabled}, ` +
            `keywords=${JSON.stringify(aiCfg?.ai_trigger_keywords)}, content="${content}", conv.ai_enabled=${conversation.ai_enabled}`
          );

          // Keyword trigger: when global AI is off, start AI if the message contains a configured keyword/phrase
          if (!shouldReply && aiCfg?.ai_trigger_enabled && Array.isArray(aiCfg.ai_trigger_keywords) && aiCfg.ai_trigger_keywords.length > 0) {
            const text = normalizeText(content);
            const matchedKw = aiCfg.ai_trigger_keywords.find((kw: string) => {
              const nk = normalizeText(kw);
              return nk.length > 0 && text.includes(nk);
            });
            if (matchedKw) {
              await supabase.from("inbox_conversations").update({ ai_enabled: true }).eq("id", conversation.id);
              conversation.ai_enabled = true;
              shouldReply = true;
              console.log(`Keyword trigger matched ("${matchedKw}") → AI enabled for conv ${conversation.id}`);
            } else {
              console.log(`No keyword matched for content "${content}" (normalized: "${text}")`);
            }
          }

          if (shouldReply) {
            fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/ai-reply`, {
              method: "POST",
              headers: {
                "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
                "Content-Type": "application/json"
              },
              body: JSON.stringify({ conversation_id: conversation.id })
            }).catch(err => console.error("Error triggering AI reply:", err));
          } else {
            console.log(`AI not triggered for conv ${conversation.id} (global off, no keyword match)`);
          }
        }
      }
    } else if (event === "qrcode.updated") {
      // Evolution rotates the QR every ~20-60s and pushes each new one here —
      // this keeps the connect screen showing a code that hasn't expired yet.
      const qrPayload = data?.qrcode || data || payload?.qrcode || {};
      const qrDataUrl = await buildQrDataUrl(
        qrPayload?.base64 ?? data?.base64,
        qrPayload?.code ?? data?.code,
      );
      if (qrDataUrl) {
        await supabase
          .from("whatsapp_instances")
          .update({ qr_code: qrDataUrl, qr_code_updated_at: new Date().toISOString(), status: "connecting" })
          .eq("id", instanceId);
        console.log(`QR code refreshed for ${instanceName}`);
      } else {
        console.error(`qrcode.updated event for ${instanceName} carried no usable QR data`);
      }
    } else if (event === "connection.update") {
      const state = data.state;
      // "connecting" is a transient state (reconnect blips) — não é desconexão
      const newStatus =
        state === "open" ? "connected" : state === "connecting" ? "connecting" : "disconnected";

      const { data: instRow } = await supabase
        .from("whatsapp_instances")
        .select("id, user_id, name, status")
        .eq("id", instanceId)
        .maybeSingle();

      await supabase
        .from("whatsapp_instances")
        .update({
          status: newStatus,
          ...(newStatus === "connected" ? { qr_code: null, qr_code_updated_at: null } : {}),
        })
        .eq("id", instanceId);

      // Fire disconnect webhook only on connected -> disconnected transition
      if (state === "close" && instRow?.status === "connected") {
        // Confirma na Evolution API — evita alarme falso em quedas momentâneas
        let reallyDown = true;
        try {
          const { data: settingsRow } = await supabase
            .from("app_settings").select("value").eq("key", "evolution").maybeSingle();
          const s: any = settingsRow?.value || {};
          const bUrl = (s.base_url || Deno.env.get("EVOLUTION_API_URL") || "").replace(/\/+$/, "");
          const aKey = s.api_key || Deno.env.get("EVOLUTION_API_KEY");
          if (bUrl && aKey) {
            await new Promise((r) => setTimeout(r, 15000));
            const chk = await fetch(`${bUrl}/instance/connectionState/${instanceName}`, {
              headers: { apikey: aKey },
            });
            if (chk.ok) {
              const cd = await chk.json();
              const cur = cd?.instance?.state || cd?.state;
              console.log(`[disconnect-check] ${instanceName} state after delay: ${cur}`);
              if (cur === "open") {
                reallyDown = false;
                await supabase.from("whatsapp_instances")
                  .update({ status: "connected" }).eq("id", instanceId);
              }
            }
          }
        } catch (e) {
          console.error("[disconnect-check] failed:", e);
        }

        if (!reallyDown) {
          console.log(`[disconnect-check] ${instanceName} reconectou — webhook não disparado`);
          return new Response(JSON.stringify({ success: true }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" }
          });
        }

        const hookUrl = Deno.env.get("WHATSAPP_DISCONNECT_WEBHOOK_URL");
        if (hookUrl) {
          let accountName = "Conta desconhecida";
          if (instRow.user_id) {
            const { data: prof } = await supabase
              .from("profiles")
              .select("nome")
              .eq("user_id", instRow.user_id)
              .maybeSingle();
            if (prof?.nome) accountName = prof.nome;
          }
          const payload = {
            event: "whatsapp_disconnected",
            account_name: accountName,
            instance_name: instRow.name || instanceName,
            message: `A instância "${instRow.name || instanceName}" da conta ${accountName} foi desconectada do WhatsApp.`,
            disconnected_at: new Date().toISOString(),
          };
          fetch(hookUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
            .then((r) => console.log("Disconnect webhook sent, status:", r.status))
            .catch((e) => console.error("Disconnect webhook failed:", e));
        } else {
          console.log("WHATSAPP_DISCONNECT_WEBHOOK_URL not set — skipping disconnect webhook");
        }
      }
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (err) {
    console.error(err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
});
