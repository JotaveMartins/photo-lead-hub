/* eslint-disable @typescript-eslint/no-explicit-any */
// Vendas para a Meta: API de Conversões para mensagens comerciais (WhatsApp).
// Funções puras (sem banco nem rede), testadas em src/test/metaConversions.test.ts.
//
// Como a Meta liga o evento ao anúncio:
// - com o ctwa_clid (id do clique no anúncio de clique para o WhatsApp), que chega na primeira
//   mensagem do lead: externalAdReply.ctwaClid na Evolution, messages[].referral.ctwa_clid na API oficial;
// Lead sem ctwa_clid não é enviado.
// A Meta não remove eventos duplicados nessa API: o CRM manda no máximo uma venda por lead.

export const MAX_EVENT_AGE_DAYS = 7;
export const MAX_ATTEMPTS = 5;
// Espera antes de enviar, para dar tempo de desfazer um lead movido para ganho por engano.
export const SEND_DELAY_MINUTES = 10;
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
  test_event_code: string | null;
}

export interface ConversionInput {
  eventId: string;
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
  if (!clid) return { kind: "skip", reason: "Lead sem clique de anúncio de WhatsApp registrado." };
  const value = Number(input.value);
  if (!Number.isFinite(value) || value <= 0) return { kind: "error", reason: "Preencha o valor do lead para enviar a venda." };

  const userData: Record<string, unknown> = { ctwa_clid: clid };
  const wabaId = text(input.wabaId) ?? text(settings.waba_id);
  const pageId = text(settings.page_id);
  if (wabaId) userData.whatsapp_business_account_id = wabaId;
  else if (pageId) userData.page_id = pageId;
  else return { kind: "error", reason: "Falta o ID da página do Facebook ou da conta do WhatsApp Business (WABA)." };
  const phone = normalizePhoneForMeta(input.leadPhone);
  if (phone) userData.ph = [await sha256Hex(phone)];

  const event: Record<string, unknown> = {
    event_name: "Purchase",
    event_time: Math.floor(eventDate.getTime() / 1000),
    event_id: input.eventId,
    action_source: "business_messaging",
    messaging_channel: "whatsapp",
    user_data: userData,
    custom_data: { currency: "BRL", value },
  };
  const body: Record<string, unknown> = { data: [event], partner_agent: PARTNER_AGENT };
  const testCode = text(settings.test_event_code);
  if (testCode) body.test_event_code = testCode;
  return { kind: "send", datasetId, body };
}

// Erro da Graph API em português curto. O texto original da Meta fica só no log da função.
export function describeMetaError(status: number, body: any): string {
  const err = body?.error;
  const code = err?.code ? ` (código ${err.code}${err.error_subcode ? `/${err.error_subcode}` : ""})` : "";
  if (status === 401 || err?.code === 190) return `Token da Meta inválido ou expirado${code}.`;
  if (err?.code === 10 || err?.code === 200) return `Sem permissão no conjunto de dados${code}. Confira o acesso do usuário do sistema.`;
  if (status >= 500) return "A Meta está fora do ar no momento. Nova tentativa no próximo ciclo.";
  return `A Meta recusou a venda${code}. Confira os IDs do conjunto de dados, da página e da conta do WhatsApp.`;
}
