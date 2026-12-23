/* eslint-disable @typescript-eslint/no-explicit-any -- dublês de banco e fetch nos testes */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { TextEncoder, TextDecoder } from "node:util";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import * as aiConversation from "../../supabase/functions/_shared/ai-conversation";
import * as aiPrompt from "../../supabase/functions/_shared/ai-prompt";
import { DEFAULT_AI_PROMPT } from "@/lib/aiDefaultPrompt";

const {
  buildBusinessContext, buildChatHistory, buildReplyRules, requestedFileIds, splitReplyIntoMessages,
  stripInternalCommands, mediaTypeFor, todayInBrasilia, typingDelayMs,
} = aiPrompt;
const FILE_A = "11111111-1111-4111-8111-111111111111";
const FILE_OTHER = "99999999-9999-4999-8999-999999999999";

describe("prompt padrão do OrçaPro", () => {
  it("usa os comandos que o ai-reply entende e não tem travessão", () => {
    expect(DEFAULT_AI_PROMPT).toContain("[CRIAR_OBSERVACAO_LEAD]");
    expect(DEFAULT_AI_PROMPT).toContain("[MOVER_LEAD_ETAPA: TRIAGEM_FEITA]");
    expect(DEFAULT_AI_PROMPT).toContain("[ENVIAR_ARQUIVO: id]");
    expect(DEFAULT_AI_PROMPT).not.toMatch(/[—–]/);
  });
});

describe("contexto do cliente", () => {
  const ctx = buildBusinessContext({
    businessName: "Pictome",
    segment: "cabines",
    contactName: "Ana",
    today: new Date("2026-12-12T23:00:00Z"),
    catalog: [
      { nome: "Plataforma 360", valor_base: 1200, unidade_cobranca: "evento", duracao_horas: 4, descricao: "Vídeos em câmera lenta" },
      { nome: "Espelho retrô", valor_base: 350, unidade_cobranca: "hora" },
      { nome: "Túnel de LED", valor_base: null },
    ],
    files: [{ id: FILE_A, name: "Catálogo.pdf", file_url: "https://x/a.pdf", description: "Catálogo geral" }],
  });

  it("traz negócio, segmento, data de Brasília e contato", () => {
    expect(ctx).toContain("Nome do negócio: Pictome");
    expect(ctx).toContain("Segmento: Cabines e totens");
    expect(ctx).toContain("Data de hoje: 12/12/2026 (sábado)");
    expect(ctx).toContain("Nome do contato no WhatsApp: Ana");
  });

  it("lista o catálogo com valor, unidade e duração", () => {
    expect(ctx).toContain("- Plataforma 360 | R$ 1.200,00 por evento | duração incluída: 4 h | Vídeos em câmera lenta");
    expect(ctx).toContain("- Espelho retrô | R$ 350,00 por hora");
    expect(ctx).toContain("- Túnel de LED | valor sob consulta");
    expect(ctx).toContain(`Catálogo.pdf (id ${FILE_A}): Catálogo geral`);
  });

  it("sem catálogo, manda não informar valores", () => {
    const empty = buildBusinessContext({ today: new Date("2026-12-13T02:00:00Z"), contactName: "5561999999999" });
    expect(empty).toContain("nenhum item cadastrado");
    expect(empty).toContain("Data de hoje: 12/12/2026");
    expect(empty).not.toContain("Nome do contato");
  });

  it("sem o catálogo do CRM, usa só as informações do negócio", () => {
    const own = buildBusinessContext({ today: new Date(), useCatalog: false, catalog: [{ nome: "Espelho retrô", valor_base: 350 }] });
    expect(own).toContain("Informações sobre o negócio");
    expect(own).not.toContain("Espelho retrô");
  });

  it("calcula a data no fuso de Brasília", () => {
    expect(todayInBrasilia(new Date("2026-12-13T02:59:00Z"))).toBe("12/12/2026 (sábado)");
  });
});

describe("comandos internos", () => {
  const reply = `Te mando o catálogo! [ENVIAR_ARQUIVO: ${FILE_A}] [ENVIAR_ARQUIVO: ${FILE_OTHER}]
[CRIAR_OBSERVACAO_LEAD]
Resumo
[/CRIAR_OBSERVACAO_LEAD]
[MOVER_LEAD_ETAPA: TRIAGEM_FEITA]`;

  it("só envia arquivos da própria conta, sem repetir", () => {
    expect(requestedFileIds(reply + ` [ENVIAR_ARQUIVO: ${FILE_A}]`, [FILE_A])).toEqual([FILE_A]);
  });

  it("o lead nunca vê os comandos", () => {
    expect(stripInternalCommands(reply)).toBe("Te mando o catálogo!");
    expect(stripInternalCommands("Ok\n[CRIAR_OBSERVACAO_LEAD]\nsem fechamento")).toBe("Ok");
  });

  it("escolhe o tipo de mídia pela extensão", () => {
    expect(mediaTypeFor("pdf", "https://x/a.pdf")).toBe("document");
    expect(mediaTypeFor(null, "https://x/a.MP4?t=1")).toBe("video");
    expect(mediaTypeFor("png", "https://x/a")).toBe("image");
  });
});

describe("mensagens separadas", () => {
  it("cada parágrafo vira uma mensagem", () => {
    expect(splitReplyIntoMessages("Oi, tudo bem?\n\nQual é a data?\n")).toEqual(["Oi, tudo bem?", "Qual é a data?"]);
    expect(splitReplyIntoMessages("Uma linha\noutra linha")).toEqual(["Uma linha\noutra linha"]);
    expect(splitReplyIntoMessages("")).toEqual([]);
  });

  it("mantém a lista junto da frase que a apresenta", () => {
    expect(splitReplyIntoMessages("Temos:\n\n- Totem\n\n- Espelho\n\nQual prefere?")).toEqual(["Temos:\n- Totem\n- Espelho", "Qual prefere?"]);
  });

  it("não passa do limite de mensagens nem perde texto", () => {
    expect(splitReplyIntoMessages("a\n\nb\n\nc\n\nd\n\ne")).toEqual(["a", "b", "c", "d\n\ne"]);
  });

  it("a pausa entre mensagens fica entre 1,2 s e 3,5 s", () => {
    expect(typingDelayMs("oi")).toBe(1200);
    expect(typingDelayMs("x".repeat(1000))).toBe(3500);
  });
});

describe("histórico e regras de não repetir", () => {
  const history = buildChatHistory([
    { direction: "inbound", body: "Oi", type: "text" },
    { direction: "inbound", body: null, type: "image" },
    { direction: "outbound", body: "Perfeito, Ana! Que legal.", type: "text" },
    { direction: "outbound", body: "nota interna", type: "text", is_note: true },
    { direction: "outbound", body: "Qual é a data?", type: "text" },
    { direction: "inbound", body: "dia 10 de abril", type: "audio" },
  ]);

  it("junta mensagens seguidas, descreve mídia e ignora notas internas", () => {
    expect(history).toEqual([
      { role: "user", content: "Oi\n\n[o cliente enviou uma imagem]" },
      { role: "assistant", content: "Perfeito, Ana! Que legal.\n\nQual é a data?" },
      { role: "user", content: "dia 10 de abril" },
    ]);
  });

  it("avisa as últimas aberturas e que já se apresentou", () => {
    const rules = buildReplyRules(history);
    expect(rules).toContain('começaram com: "Perfeito"');
    expect(rules).toContain("já se apresentou");
    expect(rules).not.toContain("triagem desta conversa já foi registrada");
    expect(buildReplyRules([])).not.toContain("já se apresentou");
    expect(buildReplyRules(history, { triageDone: true })).toContain("já foi registrada");
  });
});

// Fluxo completo do ai-reply com banco, IA e WhatsApp falsos.
describe("ai-reply envia texto e arquivo pedido", () => {
  const SERVICE_KEY = "svc";
  const OWNER = "owner";
  const tables: Record<string, any> = {
    inbox_conversations: { id: "conv-1", user_id: OWNER, status: "open", ai_enabled: true, contact_number: "5561999999999", contact_name: "Ana" },
    // Config antiga com provider "lovable": mesmo assim a chamada vai para a OpenAI.
    ai_config: { user_id: OWNER, is_active: true, provider: "lovable", api_key: "", temperature: 0.7, max_tokens: 1000, system_prompt: "PROMPT", ai_buffer_seconds: 0 },
    inbox_messages: [{ id: "m1", direction: "inbound", body: "Quero ver o catálogo", type: "text" }],
    profiles: { nome: "Pictome", segmento: "cabines" },
    services: [{ nome: "Espelho retrô", valor_base: 350, unidade_cobranca: "hora", ativo: true }],
    ai_files: [{ id: FILE_A, name: "Catálogo.pdf", file_url: "https://storage/ai-files/a.pdf", file_type: "pdf" }],
    whatsapp_instances: { id: "inst-1" },
  };
  const inserts: { table: string; rows: unknown }[] = [];
  const client = {
    from: (table: string) => {
      const value = tables[table];
      const q: any = {
        select: () => q, eq: () => q, is: () => q, gte: () => q, like: () => q, order: () => q, limit: () => q,
        single: async () => ({ data: Array.isArray(value) ? value[0] : value, error: null }),
        maybeSingle: async () => ({ data: Array.isArray(value) ? value[0] : value, error: null }),
        insert: async (rows: unknown) => { inserts.push({ table, rows }); return { data: null, error: null }; },
        update: () => q,
        then: (r: (v: unknown) => void) => r({ data: Array.isArray(value) ? value : value ? [value] : [], error: null }),
      };
      return q;
    },
    auth: { getClaims: async () => ({ data: null, error: { message: "bad" } }) },
    rpc: async (_fn: string, args: { _user_id: string }) => ({ data: adminIds.has(args._user_id), error: null }),
  };
  const adminIds = new Set([OWNER]);

  const run = async (fetchMock: (...args: any[]) => Promise<Response>) => {
    const code = ts.transpileModule(readFileSync(join(process.cwd(), "supabase/functions/ai-reply/index.ts"), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    let handler: (req: Request) => Promise<Response> = async () => new Response();
    const authExports: Record<string, unknown> = {};
    runInNewContext(ts.transpileModule(readFileSync(join(process.cwd(), "supabase/functions/_shared/caller-auth.ts"), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText, { exports: authExports, TextEncoder });
    runInNewContext(code, {
      exports: {},
      require: (mod: string) =>
        mod.includes("account-access.ts") ? { inactiveCrmResponse: async () => null }
          : mod.includes("caller-auth.ts") ? authExports
          : mod.includes("ai-prompt.ts") ? aiPrompt
          : mod.includes("ai-conversation.ts") ? aiConversation
          : { createClient: () => client },
      Deno: { env: { get: (k: string) => ({ SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY, LOVABLE_API_KEY: "l", OPENAI_API_KEY: "sk-server" } as Record<string, string>)[k] }, serve: (fn: typeof handler) => { handler = fn; } },
      fetch: fetchMock, Request, Response, URL, TextEncoder, TextDecoder, JSON, Promise, Date,
      // Sem esperar de verdade a pausa de digitação.
      setTimeout: (fn: () => void) => setTimeout(fn, 0),
      console: { error: vi.fn(), log: vi.fn() },
    });
    return handler(new Request("https://x.supabase.co/functions/v1/ai-reply", {
      method: "POST",
      headers: { Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ conversation_id: "conv-1" }),
    }));
  };

  it("não responde conversa pausada nem conta que não é de administrador", async () => {
    const fetchMock = vi.fn(async () => new Response("{}"));
    tables.inbox_conversations.ai_enabled = false;
    expect(await (await run(fetchMock)).json()).toEqual({ skipped: "ai_not_enabled_for_conversation" });
    tables.inbox_conversations.ai_enabled = true;
    adminIds.delete(OWNER);
    expect(await (await run(fetchMock)).json()).toEqual({ skipped: "ai_not_released_for_account" });
    adminIds.add(OWNER);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("manda a resposta limpa e o PDF, e registra no inbox", async () => {
    const sends: any[] = [];
    let systemPrompt = "";
    let openAiBody: any = null;
    let openAiAuth = "";
    const fetchMock = vi.fn(async (url: string, init: any) => {
      if (url.includes("ai.gateway")) throw new Error("nunca usar o gateway da Lovable");
      if (url === "https://api.openai.com/v1/chat/completions") {
        openAiBody = JSON.parse(init.body);
        openAiAuth = init.headers.Authorization;
        systemPrompt = openAiBody.messages[0].content;
        return new Response(JSON.stringify({ choices: [{ message: { content: `Claro, segue! [ENVIAR_ARQUIVO: ${FILE_A}] [ENVIAR_ARQUIVO: ${FILE_OTHER}]` } }] }));
      }
      sends.push(JSON.parse(init.body));
      return new Response("{}", { status: 200 });
    });
    const res = await run(fetchMock);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, reply: "Claro, segue!", files_sent: 1 });
    expect(openAiAuth).toBe("Bearer sk-server");
    expect(openAiBody.model).toBe("gpt-6.2-sol");
    expect(openAiBody).not.toHaveProperty("temperature");
    expect(openAiBody).not.toHaveProperty("max_tokens");
    expect(systemPrompt).toContain("PROMPT");
    expect(systemPrompt).toContain("- Espelho retrô | R$ 350,00 por hora");
    expect(sends).toHaveLength(2);
    expect(sends[0]).toMatchObject({ type: "text", content: "Claro, segue!", sent_by: "ai" });
    expect(sends[1]).toMatchObject({ type: "document", media_base64: "https://storage/ai-files/a.pdf", media_filename: "Catálogo.pdf" });
    expect(JSON.stringify(sends)).not.toContain("ENVIAR_ARQUIVO");
    const inboxRows = inserts.filter((i) => i.table === "inbox_messages").flatMap((i) => i.rows as any[]);
    expect(inboxRows.map((r) => r.body)).toEqual(["Claro, segue!", "Catálogo.pdf"]);
  });

  const replyWith = (content: string, onSend: (body: any) => Response) => vi.fn(async (url: string, init: any) =>
    url.includes("api.openai.com")
      ? new Response(JSON.stringify({ choices: [{ message: { content } }] }))
      : onSend(JSON.parse(init.body)));

  it("envia cada parágrafo separado e grava o id de cada mensagem", async () => {
    inserts.length = 0;
    const sent: string[] = [];
    const res = await run(replyWith("Oi, tudo bem?\n\nQual é a data?", (b) => {
      sent.push(b.content);
      return new Response(JSON.stringify({ success: true, result: { key: { id: `wamid-${sent.length}` } } }));
    }));
    expect(await res.json()).toMatchObject({ messages_sent: 2 });
    expect(sent).toEqual(["Oi, tudo bem?", "Qual é a data?"]);
    expect(inserts.map((i: any) => [i.rows.body, i.rows.whatsapp_message_id])).toEqual([["Oi, tudo bem?", "wamid-1"], ["Qual é a data?", "wamid-2"]]);
  });

  it("para no meio se a equipe assumir a conversa", async () => {
    const sent: string[] = [];
    await run(replyWith("Primeira\n\nSegunda", (b) => {
      sent.push(b.content);
      tables.inbox_conversations = { ...tables.inbox_conversations, ai_enabled: false };
      return new Response("{}");
    }));
    tables.inbox_conversations = { ...tables.inbox_conversations, ai_enabled: true };
    expect(sent).toEqual(["Primeira"]);
  });

  it("não envia a resposta velha quando o cliente escreve de novo", async () => {
    const original = tables.inbox_messages;
    const newer = [{ id: "m2", direction: "inbound", body: "dia 20 de março", type: "text" }];
    const onSend = vi.fn(() => new Response("{}"));
    const beforeSending = replyWith("Qual é a data?", onSend);
    expect(await (await run(vi.fn(async (url: string, init: any) => {
      tables.inbox_messages = newer;
      return beforeSending(url, init);
    }))).json()).toEqual({ skipped: "superseded_by_newer_message" });
    expect(onSend).not.toHaveBeenCalled();

    tables.inbox_messages = original;
    const sent: string[] = [];
    await run(replyWith("Primeira\n\nQual é a data?", (b) => {
      sent.push(b.content);
      tables.inbox_messages = newer;
      return new Response("{}");
    }));
    tables.inbox_messages = original;
    expect(sent).toEqual(["Primeira"]);
  });

  it("não grava no Inbox uma mensagem que o WhatsApp recusou", async () => {
    inserts.length = 0;
    const res = await run(replyWith("Oi", () => new Response("{}", { status: 400 })));
    expect(res.status).toBe(500);
    expect(inserts).toHaveLength(0);
  });
});
