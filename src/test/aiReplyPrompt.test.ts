/* eslint-disable @typescript-eslint/no-explicit-any -- dublês de banco e fetch nos testes */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { TextEncoder, TextDecoder } from "node:util";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import * as aiPrompt from "../../supabase/functions/_shared/ai-prompt";
import { DEFAULT_AI_PROMPT } from "@/lib/aiDefaultPrompt";

const { buildBusinessContext, requestedFileIds, stripInternalCommands, mediaTypeFor, todayInBrasilia } = aiPrompt;
const FILE_A = "11111111-1111-4111-8111-111111111111";
const FILE_OTHER = "99999999-9999-4999-8999-999999999999";

describe("prompt padrão do OrçaPro", () => {
  it("usa os comandos que o ai-reply entende e não tem travessão", () => {
    expect(DEFAULT_AI_PROMPT).toContain("[CRIAR_OBSERVACAO_LEAD]");
    expect(DEFAULT_AI_PROMPT).toContain("[MOVER_LEAD_ETAPA: TRIAGEM_FEITA]");
    expect(DEFAULT_AI_PROMPT).toContain("[ENVIAR_ARQUIVO: id]");
    expect(DEFAULT_AI_PROMPT).not.toMatch(/[—–]/);
    expect(DEFAULT_AI_PROMPT).not.toMatch(/noiva|casamento de vocês/i);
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

// Fluxo completo do ai-reply com banco, IA e WhatsApp falsos.
describe("ai-reply envia texto e arquivo pedido", () => {
  const SERVICE_KEY = "svc";
  const OWNER = "owner";
  const tables: Record<string, any> = {
    inbox_conversations: { id: "conv-1", user_id: OWNER, status: "pending_ai", contact_number: "5561999999999", contact_name: "Ana" },
    ai_config: { user_id: OWNER, is_active: true, provider: "lovable", system_prompt: "PROMPT", ai_buffer_seconds: 0 },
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
        select: () => q, eq: () => q, is: () => q, order: () => q, limit: () => q,
        single: async () => ({ data: Array.isArray(value) ? value[0] : value, error: null }),
        maybeSingle: async () => ({ data: Array.isArray(value) ? value[0] : value, error: null }),
        insert: async (rows: unknown) => { inserts.push({ table, rows }); return { data: null, error: null }; },
        update: () => q,
        then: (r: (v: unknown) => void) => r({ data: Array.isArray(value) ? value : value ? [value] : [], error: null }),
      };
      return q;
    },
    auth: { getClaims: async () => ({ data: null, error: { message: "bad" } }) },
    rpc: async () => ({ data: false, error: null }),
  };

  it("manda a resposta limpa e o PDF, e registra no inbox", async () => {
    const sends: any[] = [];
    let systemPrompt = "";
    const fetchMock = vi.fn(async (url: string, init: any) => {
      if (url.includes("ai.gateway")) {
        systemPrompt = JSON.parse(init.body).messages[0].content;
        return new Response(JSON.stringify({ choices: [{ message: { content: `Claro, segue! [ENVIAR_ARQUIVO: ${FILE_A}] [ENVIAR_ARQUIVO: ${FILE_OTHER}]` } }] }));
      }
      sends.push(JSON.parse(init.body));
      return new Response("{}", { status: 200 });
    });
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
          : { createClient: () => client },
      Deno: { env: { get: (k: string) => ({ SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY, LOVABLE_API_KEY: "l" } as Record<string, string>)[k] }, serve: (fn: typeof handler) => { handler = fn; } },
      fetch: fetchMock, Request, Response, URL, TextEncoder, TextDecoder, JSON, Promise, Date, setTimeout,
      console: { error: vi.fn(), log: vi.fn() },
    });
    const res = await handler(new Request("https://x.supabase.co/functions/v1/ai-reply", {
      method: "POST",
      headers: { Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ conversation_id: "conv-1" }),
    }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, reply: "Claro, segue!", files_sent: 1 });
    expect(systemPrompt).toContain("PROMPT");
    expect(systemPrompt).toContain("- Espelho retrô | R$ 350,00 por hora");
    expect(sends).toHaveLength(2);
    expect(sends[0]).toMatchObject({ type: "text", content: "Claro, segue!", sent_by: "ai" });
    expect(sends[1]).toMatchObject({ type: "document", media_base64: "https://storage/ai-files/a.pdf", media_filename: "Catálogo.pdf" });
    expect(JSON.stringify(sends)).not.toContain("ENVIAR_ARQUIVO");
    const inboxRows = inserts.filter((i) => i.table === "inbox_messages").flatMap((i) => i.rows as any[]);
    expect(inboxRows.map((r) => r.body)).toEqual(["Catálogo.pdf", "Claro, segue!"]);
  });
});
