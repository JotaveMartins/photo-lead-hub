// Regras da IA conversacional do WhatsApp, sem banco, para poderem ser testadas.
// - A IA sempre usa a OpenAI (chave OPENAI_API_KEY do servidor ou a chave própria da conta).
//   Nunca usa o gateway da Lovable, para não gastar créditos da Lovable.
// - Só responde conversas individuais (grupos são ignorados).
// - Com "frase gatilho" ligada, só começa quando a mensagem do cliente traz uma das frases
//   (ex.: a mensagem pronta do anúncio). Depois disso a conversa fica com ai_enabled = true.
// - Quando alguém da equipe responde (pelo CRM ou pelo celular), a conversa fica com
//   ai_enabled = false e a IA para de responder até alguém religar.

export const DEFAULT_AI_MODEL = "gpt-6.2-sol";
export const OPENAI_CHAT_URL = "https://api.openai.com/v1/chat/completions";

// Modelos novos (gpt-5 em diante e série o) não aceitam temperature nem max_tokens.
export function isNewGenerationModel(model: string): boolean {
  const m = (model || "").toLowerCase();
  return /^gpt-([5-9]|\d{2,})/.test(m) || /^o\d/.test(m);
}

export function normalizeText(text: string | null | undefined): string {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function matchTriggerKeyword(text: string | null | undefined, keywords: unknown): string | null {
  if (!Array.isArray(keywords)) return null;
  const body = normalizeText(text);
  if (!body) return null;
  for (const kw of keywords) {
    const nk = normalizeText(typeof kw === "string" ? kw : "");
    if (nk && body.includes(nk)) return String(kw);
  }
  return null;
}

export type AiConfigLike = {
  is_active?: boolean | null;
  ai_trigger_enabled?: boolean | null;
  ai_trigger_keywords?: string[] | null;
};

export type ConversationLike = {
  is_group?: boolean | null;
  ai_enabled?: boolean | null;
  contact_jid?: string | null;
};

export type AiStartDecision =
  | { reply: true; enable: boolean; reason: string }
  | { reply: false; enable: false; reason: string };

export function isGroupConversation(conv: ConversationLike): boolean {
  return conv.is_group === true || String(conv.contact_jid || "").endsWith("@g.us");
}

// Decide, para uma mensagem recebida, se a IA responde e se a conversa passa a ter IA ligada.
export function decideAiStart(cfg: AiConfigLike | null | undefined, conv: ConversationLike, text: string | null | undefined): AiStartDecision {
  if (!cfg?.is_active) return { reply: false, enable: false, reason: "ai_off" };
  if (isGroupConversation(conv)) return { reply: false, enable: false, reason: "group" };
  if (conv.ai_enabled === true) return { reply: true, enable: false, reason: "already_enabled" };
  if (conv.ai_enabled === false) return { reply: false, enable: false, reason: "paused" };
  if (cfg.ai_trigger_enabled) {
    const kw = matchTriggerKeyword(text, cfg.ai_trigger_keywords);
    if (!kw) return { reply: false, enable: false, reason: "no_trigger" };
    return { reply: true, enable: true, reason: `trigger:${kw}` };
  }
  return { reply: true, enable: true, reason: "all_conversations" };
}

// Corpo da chamada à OpenAI, ajustado ao modelo.
export function buildOpenAiBody(input: {
  model?: string | null;
  messages: { role: string; content: string }[];
  temperature?: number | null;
  maxTokens?: number | null;
}): Record<string, unknown> {
  const model = (input.model || "").trim() || DEFAULT_AI_MODEL;
  const body: Record<string, unknown> = { model, messages: input.messages };
  if (!isNewGenerationModel(model)) {
    if (typeof input.temperature === "number") body.temperature = input.temperature;
    if (input.maxTokens) body.max_tokens = input.maxTokens;
  }
  return body;
}

// Chave usada: a própria da conta (provedor OpenAI) ou a do servidor. Nunca a da Lovable.
export function resolveOpenAiKey(cfg: { provider?: string | null; api_key?: string | null }, serverKey: string | null | undefined): string | null {
  const own = (cfg.api_key || "").trim();
  if (own && (cfg.provider || "openai") === "openai") return own;
  return (serverKey || "").trim() || null;
}
