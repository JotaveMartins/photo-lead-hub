/* eslint-disable @typescript-eslint/no-explicit-any -- dublês de banco e fetch nos testes */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { TextEncoder, TextDecoder } from "node:util";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import * as aiConversation from "../../supabase/functions/_shared/ai-conversation";
import * as aiPrompt from "../../supabase/functions/_shared/ai-prompt";
import * as aiQuote from "../../supabase/functions/_shared/ai-quote";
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

describe("catálogo com fotos e valores por duração", () => {
  const totem = {
    id: FILE_A, nome: "Totem Rústico", valor_base: 1200, unidade_cobranca: "evento", duracao_horas: 3,
    descricao: "Fotos ilimitadas", precos: [{ horas: 5, valor: 1700 }, { horas: 4, valor: 1450 }, { horas: 0, valor: 1 }],
    fotos: ["https://storage/1.jpg", "javascript:alert(1)"],
  };

  it("mostra as durações em ordem e as fotos do item", () => {
    expect(aiPrompt.formatCatalogItem(totem)).toBe(
      `- Totem Rústico | R$ 1.200,00 por evento | duração incluída: 3 h | outras durações (valor total): 4 h por R$ 1.450,00, 5 h por R$ 1.700,00 | Fotos ilimitadas | 1 foto (id ${FILE_A})`);
  });

  it("só explica o comando de fotos quando há fotos no catálogo", () => {
    const context = (fotos: string[]) => aiPrompt.buildBusinessContext({ catalog: [{ ...totem, fotos }], today: new Date() });
    expect(context(totem.fotos)).toContain("[ENVIAR_FOTOS: id]");
    expect(context([])).not.toContain("ENVIAR_FOTOS");
  });

  it("só aceita item da conta com foto e esconde o comando do cliente", () => {
    const reply = `Veja [ENVIAR_FOTOS: ${FILE_A}] [ENVIAR_FOTOS: ${FILE_A}] [ENVIAR_FOTOS: ${FILE_OTHER}]`;
    expect(aiPrompt.requestedPhotoItems(reply, [totem])).toEqual([totem]);
    expect(aiPrompt.requestedPhotoItems(reply, [{ ...totem, fotos: [] }])).toEqual([]);
    expect(aiPrompt.stripInternalCommands(reply)).toBe("Veja");
  });
});

const STAGES = [
  { id: "novo", position: 1, stage_role: "lead", legacy_status: "Novo Lead" },
  { id: "triagem", position: 3, stage_role: "open", legacy_status: "Triagem Feita" },
  { id: "proposta", position: 4, stage_role: "proposal", legacy_status: "Proposta Enviada" },
  { id: "follow", position: 5, stage_role: "open", legacy_status: "Follow-up" },
  { id: "contrato", position: 6, stage_role: "open", legacy_status: "Contrato Enviado" },
  { id: "perdido", position: 8, stage_role: "lost", legacy_status: "Fechado Perdido" },
];
const QUOTE_REPLY = `[ENVIAR_ORCAMENTO]
Evento: 15 anos
Data: 10/04/2027
Local: Taguatinga
Item: Espelho Interativo | 4 horas | 1.450
Item: Livro de recados | R$ 158,00
Inclui: montagem; fotos ilimitadas
Pagamento: 30% de entrada
[/ENVIAR_ORCAMENTO]`;

describe("orçamento enviado pela IA", () => {
  it("monta o texto e soma o total", () => {
    expect(aiQuote.formatQuote(aiQuote.parseQuote(QUOTE_REPLY)!)).toBe(`*Seu orçamento*
Evento: 15 anos
Data: 10/04/2027
Local: Taguatinga

• Espelho Interativo (4 horas): R$ 1.450,00
• Livro de recados: R$ 158,00

*Total: R$ 1.608,00*

Está incluído:
• montagem
• fotos ilimitadas

Pagamento: 30% de entrada

A reserva da data é confirmada pela equipe no fechamento.`);
  });

  it("não envia orçamento com item sem valor, nem vaza o bloco para o cliente", () => {
    const invalid = QUOTE_REPLY.replace("R$ 158,00", "a combinar");
    expect(aiQuote.parseQuote(invalid)).toBeNull();
    expect(aiQuote.markQuote(`Oi ${invalid}`, null).trim()).toBe("Oi");
    expect(aiQuote.markQuote("Oi [ENVIAR_ORCAMENTO]\nItem: x", null).trim()).toBe("Oi");
  });

  it("lê valores e datas do jeito brasileiro", () => {
    expect(["1.450", "R$ 1.450,50", "1450.5", "800", "grátis"].map(aiQuote.parseMoney)).toEqual([1450, 1450.5, 1450.5, 800, null]);
    expect(["10/04/2027", "31/02/2027", "abril"].map(aiQuote.parseBrDate)).toEqual(["2027-04-10", null, null]);
    expect(aiQuote.brasiliaDate(new Date("2026-12-24T01:00:00Z"), 3)).toBe("2026-12-26");
  });

  it("leva o lead para proposta e follow-up, sem voltar quem já passou", () => {
    expect(aiQuote.quoteStagePath(STAGES, "novo")).toEqual(["proposta", "follow"]);
    expect(aiQuote.quoteStagePath(STAGES, "proposta")).toEqual(["follow"]);
    for (const id of ["follow", "contrato", "perdido"]) expect(aiQuote.quoteStagePath(STAGES, id)).toEqual([]);
  });

  it("avisa a IA quando o orçamento já foi enviado", () => {
    const sent = [{ role: "assistant" as const, content: `Segue\n\n${aiQuote.QUOTE_TITLE}\nEvento: x` }];
    expect(aiQuote.buildQuoteRules(aiQuote.quoteAlreadySent(sent))).toContain("já foi enviado");
    expect(aiQuote.buildQuoteRules(aiQuote.quoteAlreadySent([]))).not.toContain("já foi enviado");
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
  const updates: { table: string; rows: any }[] = [];
  const client = {
    from: (table: string) => {
      const value = tables[table];
      const q: any = {
        select: () => q, eq: () => q, is: () => q, gte: () => q, like: () => q, in: () => q, order: () => q, limit: () => q,
        single: async () => ({ data: Array.isArray(value) ? value[0] : value, error: null }),
        maybeSingle: async () => ({ data: Array.isArray(value) ? value[0] : value, error: null }),
        insert: async (rows: unknown) => { inserts.push({ table, rows }); return { data: null, error: null }; },
        update: (rows: unknown) => { updates.push({ table, rows }); return q; },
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
          : mod.includes("ai-quote.ts") ? aiQuote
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

  it("manda as fotos do produto pedido, com o nome na primeira, e registra no inbox", async () => {
    const original = tables.services;
    tables.services = [
      { id: FILE_A, nome: "Totem", valor_base: 1200, unidade_cobranca: "evento", fotos: ["https://storage/1.jpg", "https://storage/2.jpg"] },
      { id: FILE_OTHER, nome: "Sem foto", valor_base: 10, fotos: [] },
    ];
    inserts.length = 0;
    const sends: any[] = [];
    const send = replyWith(`Olha só! [ENVIAR_FOTOS: ${FILE_A}] [ENVIAR_FOTOS: ${FILE_OTHER}]`, (b) => { sends.push(b); return new Response("{}"); });
    expect(await (await run(send)).json()).toMatchObject({ reply: "Olha só!", photos_sent: 2 });
    expect(sends.slice(1).map((b) => [b.type, b.media_base64, b.content])).toEqual([
      ["image", "https://storage/1.jpg", "Totem"], ["image", "https://storage/2.jpg", undefined],
    ]);
    expect(inserts.map((i: any) => i.rows.media_url)).toEqual([undefined, "https://storage/1.jpg", "https://storage/2.jpg"]);

    // Catálogo desligado: a IA não usa os itens nem as fotos.
    tables.ai_config = { ...tables.ai_config, use_catalog: false };
    sends.length = 0;
    await run(send);
    expect(sends).toHaveLength(1);
    tables.ai_config = { ...tables.ai_config, use_catalog: true };
    tables.services = original;
  });

  it("envia o orçamento montado pelo CRM, preenche o lead e cria o follow-up", async () => {
    const original = tables.inbox_conversations;
    tables.inbox_conversations = { ...original, lead_id: "lead-1" };
    tables.leads = { id: "lead-1", stage_id: "triagem", city: null };
    tables.pipeline_stages = STAGES;
    inserts.length = 0;
    updates.length = 0;
    const sent: string[] = [];
    const res = await run(replyWith(`Prontinho, segue:\n\n${QUOTE_REPLY}\n\nFicou alguma dúvida?`, (b) => { sent.push(b.content); return new Response("{}"); }));
    expect(await res.json()).toMatchObject({ quote_sent: true, messages_sent: 3 });
    expect(sent[0]).toBe("Prontinho, segue:");
    expect(sent[1]).toContain("*Total: R$ 1.608,00*");
    expect(sent[2]).toBe("Ficou alguma dúvida?");
    expect(sent.join()).not.toContain("ORCAMENTO");
    const leadUpdates = updates.filter((u) => u.table === "leads").map((u) => u.rows);
    expect(leadUpdates[0]).toMatchObject({ valor: 1608, interesse: "Espelho Interativo, Livro de recados", data_evento: "2027-04-10", city: "Taguatinga" });
    expect(leadUpdates.slice(1)).toEqual([{ stage_id: "proposta" }, { stage_id: "follow" }]);
    expect(inserts.find((i) => i.table === "lead_tasks")?.rows).toMatchObject({ lead_id: "lead-1", title: "Follow-up 1", task_number: 1, is_cadence: false });

    // Equipe assumiu antes do orçamento sair: nada é registrado.
    updates.length = 0;
    await run(replyWith(`Segue:\n\n${QUOTE_REPLY}`, () => {
      tables.inbox_conversations = { ...tables.inbox_conversations, ai_enabled: false };
      return new Response("{}");
    }));
    expect(updates.filter((u) => u.table === "leads")).toEqual([]);
    tables.inbox_conversations = original;
  });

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
