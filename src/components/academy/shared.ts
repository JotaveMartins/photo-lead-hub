import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { addDays } from "date-fns";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase as db } from "@/integrations/supabase/client";
import { parseLocalDate } from "@/lib/utils";

export type AcademyModule = "crm" | "growth" | "comercial" | "marketing" | "financas";

/** Áreas da Academy, na ordem das fileiras da página inicial. */
export const MODULES: Array<{ id: AcademyModule; name: string; description: string }> = [
  { id: "growth", name: "Growth", description: "Estratégias de aquisição e crescimento." },
  { id: "crm", name: "CRM", description: "Domine cada tela do CRM no dia a dia." },
  { id: "comercial", name: "Comercial Assertivo", description: "Processo de vendas que converte." },
  { id: "marketing", name: "Marketing Avançado", description: "Campanhas, anúncios e posicionamento para vender mais." },
  { id: "financas", name: "Gestão Financeira", description: "Controle de caixa, preço e lucro da sua empresa." },
];
export const moduleName = (id: AcademyModule) => MODULES.find((m) => m.id === id)?.name ?? id;

export type Lesson = {
  id: string;
  module: AcademyModule;
  title: string;
  description: string | null;
  section: string | null;
  track: string;
  position: number;
  due_days: number | null;
  video_url: string | null;
  pdf: string | null;
  /** Rascunho (false) fica oculto para o aluno até ter vídeo ou PDF. */
  published?: boolean;
};

/** Capa e ordem de um módulo (trilha). */
export type Track = { module: AcademyModule; name: string; cover: string | null; position: number };

// As tabelas da Academy ainda não estão nos tipos gerados da produção. Mantemos o contrato local.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const academyDb = db as unknown as SupabaseClient<any>;
export const bucket = () => db.storage.from("academy");
export const coversBucket = () => db.storage.from("academy-covers");
export const MISSING_SCHEMA = ["PGRST202", "PGRST205", "42P01", "42883"];

export const IMAGE_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const DEFAULT_COVERS = import.meta.glob("@/assets/academy-capas/*.webp", {
  eager: true,
  import: "default",
}) as Record<string, string>;

const DEFAULT_COVER_BY_TRACK: Record<string, string> = {
  "termos primordiais": "termos-primordiais",
  "o que é resultado?": "o-que-e-resultado",
  "acompanhamento de metas": "acompanhamento-de-metas",
  "4 alavancas de crescimento": "4-alavancas",
  "crm é obrigatório!": "crm-e-obrigatorio",
  "boas-vindas": "boas-vindas",
  vendas: "vendas",
  clientes: "clientes",
  financeiro: "financeiro",
  "treinamento comercial": "treinamento-comercial",
  "scripts - fotografia": "scripts",
  "scripts - ativação de marca": "scripts",
};

/** Capa padrão que acompanha o código, usada quando o módulo não tem capa enviada pela administração. */
export function defaultCover(trackName: string) {
  const file = DEFAULT_COVER_BY_TRACK[trackName.trim().toLowerCase()];
  if (!file) return null;
  const key = Object.keys(DEFAULT_COVERS).find((k) => k.endsWith(`/${file}.webp`));
  return key ? DEFAULT_COVERS[key] : null;
}

/** Endereço público de uma capa ou banner do bucket academy-covers. */
export function coverUrl(path: string | null | undefined) {
  if (!path) return null;
  try {
    return coversBucket().getPublicUrl(path).data.publicUrl || null;
  } catch {
    return null;
  }
}

export async function read<T>(request: PromiseLike<{ data: T | null; error: unknown }>) {
  const { data, error } = await request;
  if (error || data === null) throw error || new Error("Sem dados");
  return data;
}

export function useSave() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (action: () => PromiseLike<{ error: unknown }>) => {
      const { error } = await action();
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ["academy"] }),
    onError: () => toast.error("Não foi possível salvar. Confira os dados e suas permissões."),
  });
}

export const dueDate = (start: string | null | undefined, days: number | null) =>
  start && days !== null ? addDays(parseLocalDate(start), days) : null;

export const trackKey = (module: AcademyModule, name: string) => `${module}::${name}`;

/**
 * Módulos (trilhas) de uma área na ordem da vitrine: primeiro a ordem definida pelo administrador,
 * depois a ordem das aulas. Inclui trilhas cadastradas só com capa (sem aula visível para o aluno).
 */
export function tracksOf(module: AcademyModule, lessons: Lesson[], tracks: Track[]) {
  const byName = new Map<string, { name: string; cover: string | null; order: number; lessons: Lesson[] }>();
  for (const t of tracks) {
    if (t.module !== module) continue;
    byName.set(t.name, { name: t.name, cover: t.cover, order: t.position, lessons: [] });
  }
  for (const l of lessons) {
    if (l.module !== module) continue;
    const entry = byName.get(l.track) ?? { name: l.track, cover: null, order: Number.POSITIVE_INFINITY, lessons: [] };
    entry.lessons.push(l);
    byName.set(l.track, entry);
  }
  const first = (e: { lessons: Lesson[] }) => Math.min(...e.lessons.map((l) => l.position), Number.POSITIVE_INFINITY);
  return [...byName.values()]
    .map((e) => ({ ...e, lessons: [...e.lessons].sort((a, b) => a.position - b.position || a.title.localeCompare(b.title)) }))
    .sort((a, b) => a.order - b.order || first(a) - first(b) || a.name.localeCompare(b.name, "pt-BR"));
}
export type TrackGroup = ReturnType<typeof tracksOf>[number];
