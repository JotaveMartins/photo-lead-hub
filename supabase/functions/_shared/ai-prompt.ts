// Monta o contexto do cliente que o ai-reply anexa ao prompt e trata os comandos internos
// que a IA escreve na resposta. Funções puras, sem banco, para poderem ser testadas.

export type CatalogItem = {
  id?: string;
  nome: string;
  descricao?: string | null;
  categoria?: string | null;
  valor_base?: number | null;
  unidade_cobranca?: string | null;
  duracao_horas?: number | null;
  // Valores de outras durações, além da padrão.
  precos?: unknown;
  // URLs públicas das fotos do produto.
  fotos?: string[] | null;
};

export type AiFileRef = {
  id: string;
  name: string;
  description?: string | null;
  send_condition?: string | null;
  file_url: string;
  file_type?: string | null;
};

export type BusinessContextInput = {
  businessName?: string | null;
  segment?: string | null;
  catalog?: CatalogItem[];
  // false: os itens e valores vêm só do texto "Informações sobre o negócio" da IA.
  useCatalog?: boolean;
  files?: AiFileRef[];
  contactName?: string | null;
  today: Date;
};

const SEGMENT_LABELS: Record<string, string> = {
  fotografia: "Fotografia e filmagem",
  cabines: "Cabines e totens",
  ativacao: "Ativação de marca",
  decoracao: "Decoração",
  buffet: "Buffet e gastronomia",
  som_luz: "Som, luz e estrutura",
  outro: "Outro",
};

const UNIT_LABELS: Record<string, string> = {
  evento: "por evento",
  hora: "por hora",
  unidade: "por unidade",
  pessoa: "por pessoa",
};

export const brl = (value: number) =>
  "R$ " + value.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");

const oneLine = (text: string | null | undefined, max = 200) =>
  (text || "").replace(/\s+/g, " ").trim().slice(0, max);

const WEEKDAYS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

// Data de hoje no fuso de Brasília, para a IA calcular prazos ("evento em menos de 7 dias").
export function todayInBrasilia(now: Date): string {
  const local = new Date(now.getTime() - 3 * 60 * 60 * 1000);
  const dd = String(local.getUTCDate()).padStart(2, "0");
  const mm = String(local.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${local.getUTCFullYear()} (${WEEKDAYS[local.getUTCDay()]})`;
}

// Só links https do cadastro. O WhatsApp baixa a foto por esse endereço.
export const productPhotos = (item: CatalogItem): string[] =>
  (Array.isArray(item.fotos) ? item.fotos : []).filter((u) => typeof u === "string" && /^https:\/\//i.test(u));

const hours = (h: number) => `${String(h).replace(".", ",")} h`;

export function formatCatalogItem(item: CatalogItem): string {
  const parts = [oneLine(item.nome, 120)];
  if (item.valor_base !== null && item.valor_base !== undefined && Number(item.valor_base) > 0) {
    parts.push(`${brl(Number(item.valor_base))} ${UNIT_LABELS[item.unidade_cobranca || "evento"] || "por evento"}`);
  } else {
    parts.push("valor sob consulta");
  }
  if (item.duracao_horas) parts.push(`duração incluída: ${hours(item.duracao_horas)}`);
  const others = (Array.isArray(item.precos) ? item.precos : [])
    .map((p) => ({ horas: Number(p?.horas), valor: Number(p?.valor) }))
    .filter((p) => p.horas > 0 && p.valor > 0)
    .sort((a, b) => a.horas - b.horas);
  if (others.length) parts.push(`outras durações (valor total): ${others.map((p) => `${hours(p.horas)} por ${brl(p.valor)}`).join(", ")}`);
  const desc = oneLine(item.descricao, 600);
  if (desc) parts.push(desc);
  const photos = productPhotos(item).length;
  if (item.id && photos) parts.push(`${photos === 1 ? "1 foto" : `${photos} fotos`} (id ${item.id})`);
  return "- " + parts.join(" | ");
}

export function buildBusinessContext(input: BusinessContextInput): string {
  const lines: string[] = ["", "", "---", "DADOS DO SISTEMA (atualizados automaticamente pelo CRM)"];
  lines.push(`Data de hoje: ${todayInBrasilia(input.today)}`);
  if (input.businessName) lines.push(`Nome do negócio: ${oneLine(input.businessName, 120)}`);
  const segment = input.segment ? SEGMENT_LABELS[input.segment] : null;
  if (segment) lines.push(`Segmento: ${segment}`);
  const contact = oneLine(input.contactName, 80);
  if (contact && !/^\+?\d[\d\s-]*$/.test(contact)) lines.push(`Nome do contato no WhatsApp: ${contact}`);

  const catalog = (input.catalog || []).filter((i) => oneLine(i.nome));
  lines.push("");
  if (input.useCatalog === false) {
    lines.push("Catálogo: use somente os itens e valores escritos em \"Informações sobre o negócio\". Se um valor não estiver lá, não informe; diga que a equipe envia a proposta.");
  } else if (catalog.length) {
    lines.push("Catálogo (use somente estes itens e valores):");
    for (const item of catalog.slice(0, 60)) lines.push(formatCatalogItem(item));
    if (catalog.some((i) => i.id && productPhotos(i).length)) {
      lines.push("Fotos: quando indicar um item que tem fotos, ou quando a pessoa pedir para ver, escreva [ENVIAR_FOTOS: id] no fim da mensagem, com o id do item. O CRM manda as fotos logo depois do seu texto. No máximo dois itens por resposta. Não mande de novo fotos que já foram enviadas nesta conversa, a não ser que peçam. Para item sem fotos, não prometa foto.");
    }
  } else {
    lines.push("Catálogo: nenhum item cadastrado. Não informe valores; diga que a equipe envia a proposta.");
  }

  const files = input.files || [];
  if (files.length) {
    lines.push("");
    lines.push("Arquivos que você pode enviar (escreva [ENVIAR_ARQUIVO: id] no fim da mensagem):");
    for (const f of files.slice(0, 30)) {
      const extra = [oneLine(f.description, 120), oneLine(f.send_condition, 120)].filter(Boolean).join(" | ");
      lines.push(`- ${oneLine(f.name, 120)} (id ${f.id})${extra ? `: ${extra}` : ""}`);
    }
  }
  return lines.join("\n");
}

const FILE_CMD = /\[ENVIAR_ARQUIVO:\s*([a-f0-9-]{36})\s*\]/gi;

// Ids pedidos pela IA, sem repetição, só entre os arquivos da própria conta.
export function requestedFileIds(reply: string, allowedIds: string[]): string[] {
  const allowed = new Set(allowedIds.map((id) => id.toLowerCase()));
  const out: string[] = [];
  for (const m of reply.matchAll(FILE_CMD)) {
    const id = m[1].toLowerCase();
    if (allowed.has(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

const PHOTOS_CMD = /\[ENVIAR_FOTOS:\s*([a-f0-9-]{36})\s*\]/gi;

// No máximo dois itens por resposta, para não encher a conversa de fotos.
export const MAX_PHOTO_ITEMS = 2;

// Itens cujas fotos a IA pediu para enviar: só os do catálogo da própria conta que têm foto.
export function requestedPhotoItems<T extends CatalogItem>(reply: string, catalog: T[]): T[] {
  const out: T[] = [];
  for (const m of reply.matchAll(PHOTOS_CMD)) {
    const item = catalog.find((i) => i.id?.toLowerCase() === m[1].toLowerCase());
    if (item && productPhotos(item).length && !out.includes(item)) out.push(item);
  }
  return out.slice(0, MAX_PHOTO_ITEMS);
}

// Remove todos os comandos internos para o lead nunca vê-los.
export function stripInternalCommands(reply: string): string {
  return reply
    .replace(/\[CRIAR_OBSERVACAO_LEAD\][\s\S]*?\[\/CRIAR_OBSERVACAO_LEAD\]/gi, "")
    .replace(/\[CRIAR_OBSERVACAO_LEAD\][\s\S]*$/gi, "")
    .replace(/\[MOVER_LEAD_ETAPA:[^\]]*\]/gi, "")
    .replace(/\[ENVIAR_ARQUIVO:[^\]]*\]/gi, "")
    .replace(/\[ENVIAR_FOTOS:[^\]]*\]/gi, "")
    .replace(/\[TRIAGEM_FEITA\]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Tipo de mídia da Evolution a partir da extensão do arquivo.
export function mediaTypeFor(fileType: string | null | undefined, url: string): "image" | "video" | "document" {
  const ext = (fileType || url.split("?")[0].split(".").pop() || "").toLowerCase();
  if (["jpg", "jpeg", "png", "webp", "gif"].includes(ext)) return "image";
  if (["mp4", "mov", "m4v", "3gp"].includes(ext)) return "video";
  return "document";
}

// Quantas mensagens separadas a IA manda por resposta. O que passar disso vai junto na última.
export const MAX_REPLY_PARTS = 4;

const LIST_LINE = /^\s*(?:[-*•]|\d+[.)])\s+/;

// Quebra a resposta em mensagens de WhatsApp: cada parágrafo (linha em branco) vira uma mensagem.
// Lista fica junto da frase que a apresenta, para não chegar solta.
export function splitReplyIntoMessages(reply: string, maxParts = MAX_REPLY_PARTS): string[] {
  const paragraphs = reply.replace(/\r\n/g, "\n").split(/\n[ \t]*\n+/).map((p) => p.trim()).filter(Boolean);
  const parts: string[] = [];
  for (const p of paragraphs) {
    const prev = parts[parts.length - 1];
    const continuesList = prev !== undefined && LIST_LINE.test(p) &&
      (prev.endsWith(":") || LIST_LINE.test(prev.split("\n").pop() || ""));
    if (continuesList) parts[parts.length - 1] = `${prev}\n${p}`;
    else parts.push(p);
  }
  if (parts.length <= maxParts) return parts;
  return [...parts.slice(0, maxParts - 1), parts.slice(maxParts - 1).join("\n\n")];
}

// Pausa antes da próxima mensagem, parecida com o tempo de digitar (de 1,2 s a 3,5 s).
export function typingDelayMs(text: string): number {
  return Math.min(3500, Math.max(1200, text.length * 25));
}

export type StoredMessage = { direction?: string | null; body?: string | null; type?: string | null; is_note?: boolean | null };
export type ChatTurn = { role: "user" | "assistant"; content: string };

const MEDIA_LABELS: Record<string, string> = {
  image: "uma imagem", video: "um vídeo", document: "um arquivo", audio: "um áudio", sticker: "uma figurinha",
};

// Texto que a IA lê para cada mensagem do histórico. Mídia vira uma descrição curta.
export function historyText(m: StoredMessage): string {
  const body = (m.body || "").trim();
  const label = MEDIA_LABELS[m.type || ""];
  // Áudio com body é a transcrição: a IA lê como texto.
  if (!label || (m.type === "audio" && body)) return body;
  const who = m.direction === "inbound" ? "o cliente enviou" : "enviado para o cliente:";
  return `[${who} ${label}${body ? `: ${body}` : ""}]`;
}

// Histórico para a IA: sem notas internas nem mensagens vazias, e com as mensagens seguidas da
// mesma pessoa juntas (uma resposta enviada em partes volta a ser uma resposta só).
export function buildChatHistory(messages: StoredMessage[]): ChatTurn[] {
  const turns: ChatTurn[] = [];
  for (const m of messages) {
    if (m.is_note) continue;
    const content = historyText(m);
    if (!content) continue;
    const role = m.direction === "inbound" ? "user" : "assistant";
    const last = turns[turns.length - 1];
    if (last?.role === role) last.content += `\n\n${content}`;
    else turns.push({ role, content });
  }
  return turns;
}

// Regras de formato e de não repetir, anexadas ao prompt de todas as contas (inclusive as que já
// têm um prompt salvo). As últimas aberturas vêm da conversa, para a IA variar de verdade.
export function buildReplyRules(history: ChatTurn[], opts: { triageDone?: boolean } = {}): string {
  const lines = [
    "", "", "---", "FORMATO E RITMO (vale sobre qualquer instrução anterior)",
    "Cada parágrafo separado por linha em branco é enviado como uma mensagem de WhatsApp separada.",
    "Mande de 1 a 3 mensagens curtas por resposta, cada uma com uma ideia e no máximo duas frases. Resposta simples pede uma mensagem só.",
    "Deixe a pergunta sozinha na última mensagem. No máximo uma pergunta por resposta.",
    "Não repita de volta o que a pessoa acabou de dizer nem recapitule os dados do evento. O resumo vai só na observação interna.",
    "Não diga de novo algo que você já disse nesta conversa (explicação do item, o que a equipe vai verificar, próximo passo), a não ser que perguntem.",
    "Não comece com elogio ou confirmação automática (\"Perfeito\", \"Entendi\", \"Ótimo\") em toda resposta. Muitas vezes o melhor é ir direto ao ponto.",
    "Use o nome da pessoa só de vez em quando e no máximo um emoji a cada algumas mensagens. Não use travessão, negrito ou títulos.",
  ];
  const mine = history.filter((t) => t.role === "assistant");
  if (mine.length) {
    lines.push("Você já se apresentou nesta conversa: não cumprimente nem se apresente de novo.");
    const openings = [...new Set(mine.slice(-4).map((t) => oneLine(t.content, 200).split(/[.!?,:]/)[0].split(" ").slice(0, 5).join(" ").trim()).filter(Boolean))];
    if (openings.length) lines.push(`Suas últimas respostas começaram com: ${openings.map((o) => `"${o}"`).join(", ")}. Comece de outro jeito.`);
  }
  if (opts.triageDone) {
    lines.push("A triagem desta conversa já foi registrada e a equipe já foi avisada. Não anuncie isso de novo. Só repita a observação interna se o cliente mudar algo importante; caso contrário, apenas responda o que ele perguntar.");
  }
  return lines.join("\n");
}
