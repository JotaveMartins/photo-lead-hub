// Monta o contexto do cliente que o ai-reply anexa ao prompt e trata os comandos internos
// que a IA escreve na resposta. Funções puras, sem banco, para poderem ser testadas.

export type CatalogItem = {
  nome: string;
  descricao?: string | null;
  categoria?: string | null;
  valor_base?: number | null;
  unidade_cobranca?: string | null;
  duracao_horas?: number | null;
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

const brl = (value: number) =>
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

export function formatCatalogItem(item: CatalogItem): string {
  const parts = [oneLine(item.nome, 120)];
  if (item.valor_base !== null && item.valor_base !== undefined && Number(item.valor_base) > 0) {
    parts.push(`${brl(Number(item.valor_base))} ${UNIT_LABELS[item.unidade_cobranca || "evento"] || "por evento"}`);
  } else {
    parts.push("valor sob consulta");
  }
  if (item.duracao_horas) parts.push(`duração incluída: ${String(item.duracao_horas).replace(".", ",")} h`);
  const desc = oneLine(item.descricao);
  if (desc) parts.push(desc);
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

// Remove todos os comandos internos para o lead nunca vê-los.
export function stripInternalCommands(reply: string): string {
  return reply
    .replace(/\[CRIAR_OBSERVACAO_LEAD\][\s\S]*?\[\/CRIAR_OBSERVACAO_LEAD\]/gi, "")
    .replace(/\[CRIAR_OBSERVACAO_LEAD\][\s\S]*$/gi, "")
    .replace(/\[MOVER_LEAD_ETAPA:[^\]]*\]/gi, "")
    .replace(/\[ENVIAR_ARQUIVO:[^\]]*\]/gi, "")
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
