// Origens de lead usadas no CRM. Mesma lista dos filtros e cadastros de lead.
export const LEAD_ORIGINS = [
  "Instagram", "Facebook", "Google", "Tráfego Pago", "Indicação", "Site", "WhatsApp", "Evento", "Outro",
] as const;

// Origem usada quando o trigger não tem origem definida (comportamento anterior).
export const DEFAULT_TRIGGER_ORIGIN = "Tráfego Pago";
