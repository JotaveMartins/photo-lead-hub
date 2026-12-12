// Canais de lead usados no CRM. A coluna leads.origem permanece como canal
// para manter compatibilidade com registros, filtros e relatórios existentes.
export const LEAD_ORIGINS = [
  "Instagram", "Facebook", "Google", "Tráfego Pago", "Indicação", "Site", "WhatsApp", "Evento", "Outro",
] as const;

export const PAID_TRAFFIC_CHANNEL = "Tráfego Pago";
export const PAID_TRAFFIC_SUBCHANNELS = ["Meta Ads", "Google Ads"] as const;

// Canal usado quando o gatilho não tem canal definido (comportamento anterior).
export const DEFAULT_TRIGGER_ORIGIN = PAID_TRAFFIC_CHANNEL;

export function isPaidTrafficChannel(channel: string | null | undefined) {
  return channel === PAID_TRAFFIC_CHANNEL;
}

export function attributionForChannel(
  channel: string,
  subchannel?: string | null,
  campaign?: string | null,
) {
  if (!isPaidTrafficChannel(channel)) return { subcanal: null, campanha: null };
  return {
    subcanal: subchannel?.trim() || null,
    campanha: campaign?.trim() || null,
  };
}
