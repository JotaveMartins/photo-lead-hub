/* eslint-disable @typescript-eslint/no-explicit-any */
// Leads qualificados para a Meta: API de Conversões para mensagens comerciais (WhatsApp).
// Funções puras (sem banco nem rede), testadas em src/test/metaConversions.test.ts.
//
// Como a Meta liga o evento ao anúncio:
// - com o ctwa_clid (id do clique no anúncio de clique para o WhatsApp), que chega na primeira
//   mensagem do lead: externalAdReply.ctwaClid na Evolution, messages[].referral.ctwa_clid na API oficial;
// - sem o ctwa_clid, só pela página do Facebook + telefone com hash (a Meta tenta casar a pessoa,
//   só para anúncios dos últimos 7 dias e sem garantia). Isso fica desligado por padrão.
// A Meta não remove eventos duplicados nessa API: o CRM manda no máximo um evento de cada tipo por lead.

export const META_CONVERSION_EVENTS = ["LeadSubmitted", "QualifiedLead", "Purchase"] as const;
export type MetaConversionEventName = (typeof META_CONVERSION_EVENTS)[number];

export const MAX_EVENT_AGE_DAYS = 7;
export const MAX_ATTEMPTS = 5;
export const PARTNER_AGENT = "avanzo_crm";

export interface AdReferral {
  ctwaClid: string;
  sourceId: string | null;
  sourceType: string | null;
  sourceUrl: string | null;
}

const text = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s ? s : null;
};

function fromExternalAdReply(ad: any): AdReferral | null {
  const ctwaClid = text(ad?.ctwaClid);
  if (!ctwaClid) return null;
  return {
    ctwaClid,
    sourceId: text(ad?.sourceId),
    sourceType: text(ad?.sourceType),
    sourceUrl: text(ad?.sourceUrl),
  };
}

// Evolution (Baileys): o contexto do anúncio vem em data.contextInfo.externalAdReply ou dentro
// do próprio nó da mensagem (extendedTextMessage.contextInfo, imageMessage.contextInfo...).
export function extractEvolutionAdReferral(data: any): AdReferral | null {
  if (!data || typeof data !== "object") return null;
  const direct = fromExternalAdReply(data.contextInfo?.externalAdReply);
  if (direct) return direct;
  const message = data.message;
  if (message && typeof message === "object") {
    for (const node of Object.values(message)) {
      const found = fromExternalAdReply((node as any)?.contextInfo?.externalAdReply);
      if (found) return found;
    }
  }
  return null;
}

// API oficial (Cloud API): messages[].referral.
export function extractCloudAdReferral(message: any): AdReferral | null {
  const ref = message?.referral;
  const ctwaClid = text(ref?.ctwa_clid);
  if (!ctwaClid) return null;
  return {
    ctwaClid,
    sourceId: text(ref?.source_id),
    sourceType: text(ref?.source_type),
    sourceUrl: text(ref?.source_url),
  };
}

// Colunas de inbox_conversations para gravar o clique.
export function adReferralColumns(ref: AdReferral, clickedAt: string) {
  return {
    ad_ctwa_clid: ref.ctwaClid,
    ad_source_id: ref.sourceId,
    ad_source_type: ref.sourceType,
    ad_source_url: ref.sourceUrl,
    ad_clicked_at: clickedAt,
  };
}

// Telefone no formato que a Meta pede antes do hash: só dígitos, com DDI.
// Números brasileiros sem DDI (10 ou 11 dígitos) ganham o 55.
export function normalizePhoneForMeta(phone: string | null | undefined): string | null {
  const digits = String(phone ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (digits.length < 10) return null;
  if (digits.length <= 11) return `55${digits}`;
  return digits;
}

export async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export interface ConversionSettings {
  enabled: boolean;
  dataset_id: string | null;
  page_id: string | null;
  waba_id: string | null;
  send_without_ad_click: boolean;
  test_event_code: string | null;
}

export interface ConversionInput {
  eventId: string;
  eventName: MetaConversionEventName;
  eventTime: string; // ISO
  value: number | null;
  leadPhone: string | null;
  ctwaClid: string | null;
  // WABA do número que recebeu o clique (API oficial). Sem ele, vale o da configuração.
  wabaId: string | null;
}

export type BuildResult =
  | { kind: "send"; datasetId: string; body: Record<string, unknown> }
  | { kind: "skip"; reason: string }
  | { kind: "error"; reason: string };

export async function buildConversionRequest(
  settings: ConversionSettings,
  input: ConversionInput,
  now: Date,
): Promise<BuildResult> {
  if (!settings.enabled) return { kind: "skip", reason: "Envio para a Meta desligado nesta conta." };
  const datasetId = text(settings.dataset_id);
  if (!datasetId) return { kind: "error", reason: "Falta o ID do conjunto de dados (dataset) da Meta." };

  const eventDate = new Date(input.eventTime);
  const ageMs = now.getTime() - eventDate.getTime();
  if (!Number.isFinite(ageMs) || ageMs > MAX_EVENT_AGE_DAYS * 86_400_000) {
    return { kind: "skip", reason: "Evento com mais de 7 dias: a Meta não aceita mais." };
  }

  const clid = text(input.ctwaClid);
  if (!clid && !settings.send_without_ad_click) {
    return { kind: "skip", reason: "Lead sem clique de anúncio de WhatsApp registrado." };
  }

  const phone = normalizePhoneForMeta(input.leadPhone);
  const userData: Record<string, unknown> = {};
  const wabaId = text(input.wabaId) ?? text(settings.waba_id);
  const pageId = text(settings.page_id);

  if (clid) {
    userData.ctwa_clid = clid;
    if (wabaId) userData.whatsapp_business_account_id = wabaId;
    else if (pageId) userData.page_id = pageId;
    else return { kind: "error", reason: "Falta o ID da página do Facebook ou da conta do WhatsApp Business (WABA)." };
  } else {
    if (!pageId) return { kind: "error", reason: "Sem clique de anúncio, a Meta exige o ID da página do Facebook." };
    if (!phone) return { kind: "skip", reason: "Lead sem clique de anúncio e sem telefone válido." };
    userData.page_id = pageId;
  }
  if (phone) userData.ph = [await sha256Hex(phone)];

  const event: Record<string, unknown> = {
    event_name: input.eventName,
    event_time: Math.floor(eventDate.getTime() / 1000),
    event_id: input.eventId,
    action_source: "business_messaging",
    messaging_channel: "whatsapp",
    user_data: userData,
  };
  if (input.eventName === "Purchase") {
    const value = Number(input.value);
    event.custom_data = { currency: "BRL", value: Number.isFinite(value) && value > 0 ? value : 0 };
  }

  const body: Record<string, unknown> = { data: [event], partner_agent: PARTNER_AGENT };
  const testCode = text(settings.test_event_code);
  if (testCode) body.test_event_code = testCode;
  return { kind: "send", datasetId, body };
}

// Erro da Graph API em português curto, sem repetir dados do lead.
export function describeMetaError(status: number, body: any): string {
  const err = body?.error;
  const parts = [
    err?.error_user_title,
    err?.error_user_msg ?? err?.message,
  ].filter(Boolean);
  const code = err?.code ? ` (código ${err.code}${err.error_subcode ? `/${err.error_subcode}` : ""})` : "";
  if (status === 401 || err?.code === 190) return `Token da Meta inválido ou expirado${code}.`;
  if (err?.code === 10 || err?.code === 200) return `Sem permissão no conjunto de dados${code}: ${parts.join(": ") || "confira o acesso do usuário do sistema."}`;
  return `Meta recusou o evento${code}: ${parts.join(": ") || `HTTP ${status}`}`.slice(0, 500);
}
