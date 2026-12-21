// WhatsApp oficial (Cloud API da Meta): regras puras, sem banco e sem rede.
// Usado por whatsapp-cloud-webhook, whatsapp-cloud-connect e send-whatsapp-message.
import { type AdReferral, extractCloudAdReferral } from "./meta-conversions.ts";

export const GRAPH_VERSION = "v25.0";
export const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;

export const digitsOnly = (value: unknown) => String(value ?? "").replace(/\D/g, "");

// ---------------------------------------------------------------------------
// Assinatura do webhook (X-Hub-Signature-256 = "sha256=" + HMAC-SHA256(corpo, app secret))
// ---------------------------------------------------------------------------
export async function hmacSha256Hex(secret: string, body: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(body)));
  return [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function isValidMetaSignature(rawBody: string, header: string | null, appSecret: string | undefined): Promise<boolean> {
  if (!appSecret || !header || !header.startsWith("sha256=")) return false;
  const expected = await hmacSha256Hex(appSecret, rawBody);
  const provided = header.slice(7).toLowerCase();
  if (provided.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

// ---------------------------------------------------------------------------
// Leitura do webhook
// ---------------------------------------------------------------------------
export type CloudMessageType = "text" | "image" | "video" | "audio" | "document";

export interface CloudInboxMessage {
  phoneNumberId: string;
  id: string;
  // inbound: o cliente escreveu. outbound: alguém da empresa respondeu pelo app do celular (coexistência).
  direction: "inbound" | "outbound";
  contact: string; // número do cliente, só dígitos
  contactName: string | null;
  timestamp: string | null; // ISO
  type: CloudMessageType;
  body: string;
  mediaId: string | null;
  mimeType: string | null;
  filename: string | null;
  // Clique do anúncio de clique para o WhatsApp (messages[].referral), só em mensagens recebidas.
  adReferral?: AdReferral | null;
}

export interface CloudStatus {
  phoneNumberId: string;
  id: string;
  status: string; // sent, delivered, read, failed
  recipient: string;
  errorCode: number | null;
  errorTitle: string | null;
}

export interface ParsedCloudWebhook {
  messages: CloudInboxMessage[];
  statuses: CloudStatus[];
  ignoredFields: string[];
}

const toIso = (unixSeconds: unknown): string | null => {
  const n = Number(unixSeconds);
  if (!Number.isFinite(n) || n <= 0) return null;
  return new Date(n * 1000).toISOString();
};

function readContent(m: any): Pick<CloudInboxMessage, "type" | "body" | "mediaId" | "mimeType" | "filename"> {
  const base = { type: "text" as CloudMessageType, body: "", mediaId: null as string | null, mimeType: null as string | null, filename: null as string | null };
  switch (m?.type) {
    case "text":
      return { ...base, body: String(m.text?.body ?? "") };
    case "image":
      return { ...base, type: "image", body: String(m.image?.caption ?? ""), mediaId: m.image?.id ?? null, mimeType: m.image?.mime_type ?? "image/jpeg" };
    case "sticker":
      return { ...base, type: "image", mediaId: m.sticker?.id ?? null, mimeType: m.sticker?.mime_type ?? "image/webp" };
    case "video":
      return { ...base, type: "video", body: String(m.video?.caption ?? ""), mediaId: m.video?.id ?? null, mimeType: m.video?.mime_type ?? "video/mp4" };
    case "audio":
      return { ...base, type: "audio", mediaId: m.audio?.id ?? null, mimeType: m.audio?.mime_type ?? "audio/ogg" };
    case "document":
      return {
        ...base, type: "document",
        body: String(m.document?.caption ?? m.document?.filename ?? ""),
        mediaId: m.document?.id ?? null, mimeType: m.document?.mime_type ?? null, filename: m.document?.filename ?? null,
      };
    case "reaction": {
      const emoji = m.reaction?.emoji ?? "";
      return { ...base, body: emoji ? `Reagiu: ${emoji}` : "Removeu reação" };
    }
    case "location": {
      const loc = m.location ?? {};
      const label = [loc.name, loc.address].filter(Boolean).join(", ");
      return { ...base, body: `Localização: ${label ? label + " " : ""}(${loc.latitude}, ${loc.longitude})` };
    }
    case "contacts": {
      const names = (m.contacts ?? []).map((c: any) => c?.name?.formatted_name).filter(Boolean);
      return { ...base, body: names.length ? `Contato compartilhado: ${names.join(", ")}` : "Contato compartilhado" };
    }
    case "button":
      return { ...base, body: String(m.button?.text ?? m.button?.payload ?? "") };
    case "interactive":
      return { ...base, body: String(m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? "") };
    default:
      return { ...base, body: "[Mensagem não suportada pelo CRM. Veja no celular.]" };
  }
}

export function parseCloudWebhook(payload: any): ParsedCloudWebhook {
  const out: ParsedCloudWebhook = { messages: [], statuses: [], ignoredFields: [] };
  if (payload?.object !== "whatsapp_business_account") return out;
  for (const entry of payload.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      const field = change?.field;
      const value = change?.value ?? {};
      const phoneNumberId = String(value?.metadata?.phone_number_id ?? "");
      const businessNumber = digitsOnly(value?.metadata?.display_phone_number);
      if (field === "messages") {
        const names = new Map<string, string>();
        for (const c of value.contacts ?? []) {
          if (c?.wa_id && c?.profile?.name) names.set(digitsOnly(c.wa_id), String(c.profile.name));
        }
        for (const m of value.messages ?? []) {
          if (!m?.id) continue;
          const contact = digitsOnly(m.from);
          const adReferral = extractCloudAdReferral(m);
          out.messages.push({
            phoneNumberId, id: String(m.id), direction: "inbound", contact,
            contactName: names.get(contact) ?? null, timestamp: toIso(m.timestamp), ...readContent(m),
            ...(adReferral ? { adReferral } : {}),
          });
        }
        for (const s of value.statuses ?? []) {
          if (!s?.id) continue;
          const err = (s.errors ?? [])[0];
          out.statuses.push({
            phoneNumberId, id: String(s.id), status: String(s.status ?? ""), recipient: digitsOnly(s.recipient_id),
            errorCode: err?.code ?? null, errorTitle: err?.title ?? err?.message ?? null,
          });
        }
      } else if (field === "smb_message_echoes") {
        // Mensagens que a empresa mandou pelo app WhatsApp Business do celular.
        for (const m of value.message_echoes ?? []) {
          if (!m?.id) continue;
          const to = digitsOnly(m.to);
          const from = digitsOnly(m.from);
          const contact = to && to !== businessNumber ? to : from;
          out.messages.push({
            phoneNumberId, id: String(m.id), direction: "outbound", contact,
            contactName: null, timestamp: toIso(m.timestamp), ...readContent(m),
          });
        }
      } else if (field) {
        out.ignoredFields.push(field);
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Envio
// ---------------------------------------------------------------------------
export interface CloudSendInput {
  to: string;
  type: string; // text, image, video, audio, document
  content?: string | null;
  link?: string | null;
  mediaId?: string | null;
  filename?: string | null;
}

export function buildCloudMessage(input: CloudSendInput): Record<string, unknown> {
  const to = digitsOnly(input.to);
  if (!to) throw new Error("Número do destinatário inválido");
  const base = { messaging_product: "whatsapp", recipient_type: "individual", to };
  if (input.type === "text") {
    const body = String(input.content ?? "").trim();
    if (!body) throw new Error("Mensagem vazia");
    return { ...base, type: "text", text: { body, preview_url: true } };
  }
  const kind = ["image", "video", "audio", "document"].includes(input.type) ? input.type : "document";
  const media: Record<string, unknown> = input.mediaId ? { id: input.mediaId } : { link: input.link };
  if (!input.mediaId && !input.link) throw new Error("Arquivo da mensagem não informado");
  if (input.content && kind !== "audio") media.caption = input.content;
  if (kind === "document" && input.filename) media.filename = input.filename;
  return { ...base, type: kind, [kind]: media };
}

// O CRM manda mídia em base64 (com ou sem "data:...;base64,") ou como URL pública (IA).
export function splitMediaInput(value: string | null | undefined, fallbackMime?: string | null):
  { kind: "link"; link: string } | { kind: "bytes"; bytes: Uint8Array; mime: string } | null {
  if (!value) return null;
  const v = String(value).trim();
  if (/^https:\/\//i.test(v)) return { kind: "link", link: v };
  const m = v.match(/^data:([^;,]+)?(?:;[^,]*)?;base64,(.*)$/s);
  const b64 = (m ? m[2] : v).replace(/\s/g, "");
  const mime = (m?.[1] || fallbackMime || "application/octet-stream").toLowerCase();
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { kind: "bytes", bytes, mime };
}

// Número para a Cloud API: só dígitos de telefone. Identidades @lid (da Evolution) não servem.
export function cloudRecipient(opts: { jid?: string | null; phone?: string | null; leadWhatsapp?: string | null }): string {
  const jid = String(opts.jid ?? "");
  if (jid.endsWith("@s.whatsapp.net")) return digitsOnly(jid.split("@")[0]);
  const phone = String(opts.phone ?? "");
  if (phone && !phone.endsWith("@lid")) {
    const d = digitsOnly(phone.split("@")[0]);
    if (d) return d;
  }
  return digitsOnly(String(opts.leadWhatsapp ?? "").split("@")[0]);
}

// Mensagens de erro da Meta em português claro para a equipe.
export function friendlyCloudError(errorBody: any): string {
  const err = errorBody?.error ?? errorBody ?? {};
  const code = Number(err.code);
  const sub = Number(err.error_subcode);
  if (code === 131047) return "Já passaram 24 horas desde a última mensagem do cliente. Fora dessa janela a Meta só deixa enviar um modelo aprovado.";
  if (code === 131026) return "A Meta não conseguiu entregar: o número pode não ter WhatsApp ou não aceitou mensagens da empresa.";
  if (code === 131049) return "A Meta segurou esta mensagem para não sobrecarregar o cliente. Tente mais tarde ou espere ele responder.";
  if (code === 131056) return "Muitas mensagens seguidas para o mesmo número. Espere um pouco e tente de novo.";
  if (code === 190 || sub === 463 || sub === 460) return "A conexão com o WhatsApp oficial expirou. Conecte o número de novo em Configurações do WhatsApp.";
  if (code === 100 && /phone/i.test(String(err.message ?? ""))) return "Número de WhatsApp inválido.";
  const detail = err.error_user_msg || err.message || "erro desconhecido";
  return `A Meta recusou o envio: ${detail}`;
}

// Tokens do Cadastro Incorporado vencem em 60 dias; renova quando faltam até 15.
export const REFRESH_WINDOW_DAYS = 15;
export function tokenNeedsRefresh(expiresAt: string | null | undefined, now: Date): boolean {
  if (!expiresAt) return false; // token sem validade não precisa renovar
  const t = Date.parse(expiresAt);
  if (!Number.isFinite(t)) return true;
  if (t <= now.getTime()) return false; // já venceu: só reconectando
  return t - now.getTime() <= REFRESH_WINDOW_DAYS * 86_400_000;
}
