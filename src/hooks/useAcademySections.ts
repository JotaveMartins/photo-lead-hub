import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

// As tabelas da Academy ainda não estão nos tipos gerados.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const academyDb = supabase as unknown as SupabaseClient<any>;

/**
 * Telas do CRM que têm aula publicada e liberada para quem está logado.
 * A RLS já esconde rascunhos e áreas bloqueadas, então o atalho "Aulas desta tela" só aparece quando leva a algo.
 */
export function useAcademySections() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["academy", user?.id, "sections"],
    enabled: !!user,
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await academyDb.from("academy_lessons").select("section").not("section", "is", null);
      if (error) return new Set<string>();
      return new Set((data ?? []).map((row: { section: string | null }) => row.section).filter(Boolean) as string[]);
    },
  });
}
