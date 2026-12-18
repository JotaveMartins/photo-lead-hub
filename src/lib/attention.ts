// Regras da caixa "Precisa de você agora" do Início.

/** Leads sem nenhuma movimentação há este número de dias são considerados parados. */
export const STALE_LEAD_DAYS = 7;

/** Texto curto de há quanto tempo algo está esperando: "agora", "15 min", "3 h", "2 dias". */
export function waitingLabel(since: string | Date | null | undefined, now: Date = new Date()): string {
  if (!since) return "";
  const t = typeof since === "string" ? Date.parse(since) : since.getTime();
  if (Number.isNaN(t)) return "";
  const min = Math.max(0, Math.floor((now.getTime() - t) / 60000));
  if (min < 1) return "agora";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? "1 dia" : `${d} dias`;
}

/** Quanto maior a espera, mais forte o destaque: até 1 h normal, até 1 dia atenção, depois urgente. */
export function waitingTone(since: string | Date | null | undefined, now: Date = new Date()): "normal" | "warning" | "urgent" {
  if (!since) return "normal";
  const t = typeof since === "string" ? Date.parse(since) : since.getTime();
  const min = (now.getTime() - t) / 60000;
  if (min <= 60) return "normal";
  if (min <= 24 * 60) return "warning";
  return "urgent";
}

/** Data limite (ISO) a partir da qual um lead em aberto conta como parado. */
export function staleCutoff(now: Date = new Date(), days = STALE_LEAD_DAYS): string {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
}
