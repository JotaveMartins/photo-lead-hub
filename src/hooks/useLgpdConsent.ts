import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { TERMS_VERSION } from "@/lib/lgpdTerms";

// A tabela entra na mesma migração do Academy; os tipos gerados ainda não a conhecem.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

export type LgpdConsent = {
  terms_version: string;
  marketing_consent: boolean;
  accepted_at: string;
};

/** Último registro de aceite da conta logada. */
export const useLgpdConsent = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["lgpd-consent", user?.id],
    enabled: !!user,
    retry: false,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await db
        .from("lgpd_consents")
        .select("terms_version, marketing_consent, accepted_at")
        .eq("user_id", user!.id)
        .order("accepted_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      return ((data ?? [])[0] ?? null) as LgpdConsent | null;
    },
  });
};

export const needsLgpdConsent = (consent: LgpdConsent | null | undefined) =>
  !consent || consent.terms_version !== TERMS_VERSION;

/** Cada aceite ou revogação vira um registro novo; nada é editado nem apagado. */
export const useSaveLgpdConsent = () => {
  const { user } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { marketing: boolean }) => {
      const { error } = await db.from("lgpd_consents").insert({
        terms_version: TERMS_VERSION,
        accepted_terms: true,
        marketing_consent: input.marketing,
        user_agent: typeof navigator === "undefined" ? null : navigator.userAgent.slice(0, 500),
      });
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ["lgpd-consent", user?.id] }),
  });
};
