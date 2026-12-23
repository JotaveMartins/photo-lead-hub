// Orçamento que a IA envia no WhatsApp. A IA só informa os dados; o texto e o total são montados
// aqui, para o formato ser sempre o mesmo e a soma nunca sair errada. Funções puras.
import { brl, type ChatTurn } from "./ai-prompt.ts";

export type QuoteItem = { nome: string; detalhe: string; valor: number };
export type Quote = {
  evento: string;
  data: string; // como o cliente disse, para mostrar
  dataIso: string | null; // AAAA-MM-DD, só quando a data está completa
  local: string;
  itens: QuoteItem[];
  inclui: string[];
  pagamento: string;
  total: number;
};

export const QUOTE_TITLE = "*Seu orçamento*";
const QUOTE_BLOCK = /\[ENVIAR_ORCAMENTO\]([\s\S]*?)\[\/ENVIAR_ORCAMENTO\]/i;
const QUOTE_LEFTOVER = /\[ENVIAR_ORCAMENTO\][\s\S]*?(\[\/ENVIAR_ORCAMENTO\]|$)/gi;
const QUOTE_SLOT = "{{ORCAMENTO}}";

const clean = (text: string, max = 200) => text.replace(/[*_`~[\]{}]/g, "").replace(/\s+/g, " ").trim().slice(0, max);

// "R$ 1.450,00", "1.450", "1450" e "1450.50" viram número. Texto ("a combinar") vira null.
export function parseMoney(text: string): number | null {
  const raw = text.replace(/r\$/i, "").replace(/\s/g, "");
  if (!/^\d[\d.,]*$/.test(raw)) return null;
  const normalized = raw.includes(",")
    ? raw.replace(/\./g, "").replace(",", ".")
    : /^\d{1,3}(\.\d{3})+$/.test(raw) ? raw.replace(/\./g, "") : raw;
  const value = Number(normalized);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

export function parseBrDate(text: string): string | null {
  const m = text.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
  if (!m) return null;
  const iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : null;
}

// null quando falta item ou valor: sem isso não há orçamento para enviar.
export function parseQuote(reply: string): Quote | null {
  const block = reply.match(QUOTE_BLOCK)?.[1];
  if (!block) return null;
  const quote: Quote = { evento: "", data: "", dataIso: null, local: "", itens: [], inclui: [], pagamento: "", total: 0 };
  for (const line of block.split("\n")) {
    const m = line.match(/^\s*(evento|data|local|item|inclui|pagamento)\s*:\s*(.+)$/i);
    if (!m) continue;
    const value = m[2].trim();
    switch (m[1].toLowerCase()) {
      case "evento": quote.evento = clean(value, 80); break;
      case "data": quote.data = clean(value, 60); quote.dataIso = parseBrDate(value); break;
      case "local": quote.local = clean(value, 120); break;
      case "inclui": quote.inclui.push(...value.split(";").map((v) => clean(v, 120)).filter(Boolean)); break;
      case "pagamento": quote.pagamento = clean(value, 240); break;
      case "item": {
        const [nome = "", ...rest] = value.split("|").map((v) => v.trim());
        const valor = rest.length ? parseMoney(rest[rest.length - 1]) : null;
        // Um item sem valor deixaria o total errado, então o orçamento inteiro não sai.
        if (!clean(nome) || valor === null) return null;
        quote.itens.push({ nome: clean(nome, 100), detalhe: clean(rest.slice(0, -1).join(", "), 100), valor });
      }
    }
  }
  quote.total = Math.round(quote.itens.reduce((sum, i) => sum + i.valor, 0) * 100) / 100;
  return quote.total > 0 ? quote : null;
}

export function formatQuote(quote: Quote): string {
  const sections = [
    [
      QUOTE_TITLE,
      quote.evento && `Evento: ${quote.evento}`,
      quote.data && `Data: ${quote.data}`,
      quote.local && `Local: ${quote.local}`,
    ],
    quote.itens.map((i) => `• ${i.nome}${i.detalhe ? ` (${i.detalhe})` : ""}: ${i.valor ? brl(i.valor) : "sem custo"}`),
    [`*Total: ${brl(quote.total)}*`],
    quote.inclui.length ? ["Está incluído:", ...quote.inclui.map((i) => `• ${i}`)] : [],
    quote.pagamento ? [`Pagamento: ${quote.pagamento}`] : [],
    ["A reserva da data é confirmada pela equipe no fechamento."],
  ];
  return sections.map((s) => s.filter(Boolean).join("\n")).filter(Boolean).join("\n\n");
}

// Troca o bloco por uma marca em parágrafo próprio. Depois da divisão em mensagens, fillQuote
// coloca o orçamento no lugar, inteiro numa mensagem só. Sem orçamento válido, o bloco some.
export const markQuote = (reply: string, quote: Quote | null): string => {
  const marked = quote ? reply.replace(QUOTE_BLOCK, `\n\n${QUOTE_SLOT}\n\n`) : reply;
  return marked.replace(QUOTE_LEFTOVER, "");
};
export const hasQuote = (part: string) => part.includes(QUOTE_SLOT);
export const fillQuote = (part: string, quote: Quote | null) =>
  part.split(QUOTE_SLOT).join(quote ? formatQuote(quote) : "").trim();

export const quoteAlreadySent = (history: ChatTurn[]) =>
  history.some((t) => t.role === "assistant" && t.content.includes(QUOTE_TITLE));

// Anexado ao prompt de todas as contas: a promessa do produto é entregar o orçamento já enviado.
export function buildQuoteRules(alreadySent: boolean): string {
  const lines = [
    "", "", "---", "ORÇAMENTO (vale sobre qualquer instrução anterior)",
    "Quem envia o orçamento é você, na própria conversa. A equipe só faz o acompanhamento depois. Não diga que a equipe vai mandar o orçamento ou a proposta, a não ser para item sem valor informado.",
    "Antes, apresente a atração e tire as dúvidas. Assim que souber a atração, a duração, a data e a cidade, envie o orçamento sem esperar a pessoa pedir. Se faltar só um desses dados, pergunte por ele. Se a pessoa pedir o orçamento e não souber a data ou o local, envie mesmo assim com \"a definir\".",
    "Para enviar, escreva o bloco abaixo no ponto da resposta em que o orçamento deve aparecer. O CRM monta a mensagem, soma o total e envia. Não repita os valores no resto do texto.",
    "[ENVIAR_ORCAMENTO]",
    "Evento: tipo do evento",
    "Data: dd/mm/aaaa",
    "Local: cidade ou local",
    "Item: nome da atração | duração | valor em número",
    "Inclui: o que está incluído, separado por ponto e vírgula",
    "Pagamento: condições de pagamento",
    "[/ENVIAR_ORCAMENTO]",
    "Use uma linha Item para cada atração, adicional ou deslocamento cobrado. Use somente valores que estão nas informações do negócio ou no catálogo, já calculados para a duração pedida. Se algum item não tiver valor, não envie o orçamento: diga que a equipe completa e registre a observação.",
    "Omita Inclui ou Pagamento se não houver essa informação. Antes do bloco, uma frase curta. Depois dele, uma pergunta leve, como se ficou alguma dúvida.",
    "Na mesma resposta do orçamento, escreva também a observação interna da triagem, se ela ainda não foi registrada.",
  ];
  if (alreadySent) {
    lines.push("O orçamento desta conversa já foi enviado. Agora só tire dúvidas. Envie outro somente se mudar a atração, a duração, a data, o local ou se a pessoa pedir. Se a pessoa quiser fechar, diga que a equipe confirma a data e segue com o contrato, e registre isso na observação interna.");
  }
  return lines.join("\n");
}

// Data de Brasília, com dias somados, em AAAA-MM-DD.
export const brasiliaDate = (now: Date, addDays = 0): string =>
  new Date(now.getTime() - 3 * 3_600_000 + addDays * 86_400_000).toISOString().slice(0, 10);

type Stage = { id: string; position: number; stage_role: string; legacy_status: string | null };

// Etapas por onde o lead passa quando o orçamento sai: a de proposta e, se existir, Follow-up
// (igual ao que o Kanban faz). Vazio quando o lead já passou desse ponto do funil.
export function quoteStagePath(stages: Stage[], currentStageId: string | null): string[] {
  const proposal = stages.find((s) => s.stage_role === "proposal");
  if (!proposal) return [];
  const followUp = proposal.legacy_status === "Proposta Enviada"
    ? stages.find((s) => s.legacy_status === "Follow-up") : undefined;
  const current = stages.find((s) => s.id === currentStageId);
  if (current && (["won", "lost"].includes(current.stage_role) || current.position >= (followUp ?? proposal).position)) return [];
  return [proposal, followUp].filter((s): s is Stage => !!s && s.id !== currentStageId).map((s) => s.id);
}
