// Segmento do negócio do cliente do CRM. Define textos e módulos padrão.
export const BUSINESS_SEGMENTS = [
  { value: "fotografia", label: "Fotografia e filmagem" },
  { value: "cabines", label: "Cabines e totens" },
  { value: "ativacao", label: "Ativação de marca" },
  { value: "decoracao", label: "Decoração" },
  { value: "buffet", label: "Buffet e gastronomia" },
  { value: "som_luz", label: "Som, luz e estrutura" },
  { value: "outro", label: "Outro" },
] as const;

export type BusinessSegment = (typeof BUSINESS_SEGMENTS)[number]["value"];

export const segmentLabel = (value: string | null | undefined) =>
  BUSINESS_SEGMENTS.find((s) => s.value === value)?.label ?? null;

// Entregas (pós-evento com galerias) nasceu para fotografia. Quem não escolheu
// segmento continua vendo, para não esconder nada de quem já usa.
export function showsEntregas(segmento: string | null | undefined, usaEntregas: boolean | null | undefined) {
  if (usaEntregas !== null && usaEntregas !== undefined) return usaEntregas;
  return !segmento || segmento === "fotografia";
}

export const BILLING_UNITS = [
  { value: "evento", label: "Por evento", suffix: "" },
  { value: "hora", label: "Por hora", suffix: " / hora" },
  { value: "unidade", label: "Por unidade", suffix: " / unidade" },
  { value: "pessoa", label: "Por pessoa", suffix: " / pessoa" },
] as const;

export type BillingUnit = (typeof BILLING_UNITS)[number]["value"];

export const billingSuffix = (unit: string | null | undefined) =>
  BILLING_UNITS.find((u) => u.value === unit)?.suffix ?? "";
