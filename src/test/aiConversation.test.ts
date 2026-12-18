import { describe, expect, it } from "vitest";
import {
  buildOpenAiBody, decideAiStart, isNewGenerationModel, matchTriggerKeyword, resolveOpenAiKey,
} from "../../supabase/functions/_shared/ai-conversation";

const ON = { is_active: true, ai_trigger_enabled: true, ai_trigger_keywords: ["Vi o anúncio e quero um orçamento"] };

describe("quando a IA começa a responder", () => {
  it("com a IA desligada, nunca responde", () => {
    expect(decideAiStart({ ...ON, is_active: false }, { ai_enabled: true }, "oi").reply).toBe(false);
    expect(decideAiStart(null, {}, "oi").reply).toBe(false);
  });

  it("ignora grupos", () => {
    expect(decideAiStart(ON, { is_group: true, ai_enabled: true }, "oi").reason).toBe("group");
    expect(decideAiStart(ON, { contact_jid: "123@g.us" }, ON.ai_trigger_keywords[0]).reason).toBe("group");
  });

  it("com frase gatilho, só liga quando o cliente manda a frase (sem acento e maiúscula)", () => {
    expect(decideAiStart(ON, {}, "Oi, quanto custa?")).toMatchObject({ reply: false, reason: "no_trigger" });
    expect(decideAiStart(ON, { ai_enabled: null }, "Olá! vi o ANUNCIO e quero um orcamento")).toMatchObject({ reply: true, enable: true });
  });

  it("depois de ligada, continua respondendo; pausada pela equipe, para", () => {
    expect(decideAiStart(ON, { ai_enabled: true }, "e o valor?")).toMatchObject({ reply: true, enable: false });
    expect(decideAiStart(ON, { ai_enabled: false }, ON.ai_trigger_keywords[0])).toMatchObject({ reply: false, reason: "paused" });
  });

  it("sem frase gatilho, responde conversas novas", () => {
    expect(decideAiStart({ is_active: true, ai_trigger_enabled: false }, {}, "oi")).toMatchObject({ reply: true, enable: true });
  });

  it("ignora frases vazias", () => {
    expect(matchTriggerKeyword("qualquer coisa", ["", "  "])).toBeNull();
    expect(matchTriggerKeyword("", ["oi"])).toBeNull();
  });
});

describe("chamada à OpenAI", () => {
  it("modelos novos vão sem temperature e max_tokens", () => {
    const body = buildOpenAiBody({ model: "gpt-6.2-sol", messages: [], temperature: 0.7, maxTokens: 1000 });
    expect(body).toEqual({ model: "gpt-6.2-sol", messages: [] });
    expect(isNewGenerationModel("gpt-5.5")).toBe(true);
    expect(isNewGenerationModel("o4-mini")).toBe(true);
  });

  it("modelos antigos mantêm temperature e max_tokens; sem modelo usa o padrão", () => {
    expect(buildOpenAiBody({ model: "gpt-4o", messages: [], temperature: 0.5, maxTokens: 800 })).toMatchObject({ temperature: 0.5, max_tokens: 800 });
    expect(buildOpenAiBody({ model: "", messages: [] }).model).toBe("gpt-6.2-sol");
  });

  it("usa a chave do servidor e nunca a da Lovable", () => {
    expect(resolveOpenAiKey({ provider: "lovable", api_key: "" }, "sk-server")).toBe("sk-server");
    expect(resolveOpenAiKey({ provider: "openai", api_key: "sk-own" }, "sk-server")).toBe("sk-own");
    expect(resolveOpenAiKey({ provider: "groq", api_key: "gsk" }, "sk-server")).toBe("sk-server");
    expect(resolveOpenAiKey({ provider: "openai", api_key: "" }, undefined)).toBeNull();
  });
});
