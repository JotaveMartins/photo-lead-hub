import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEffectiveUserId } from "@/hooks/useEffectiveUserId";
import { edgeFunctionError } from "@/lib/edgeFunctionError";
import { toast } from "sonner";

export interface MetaConversionSettings {
  user_id: string;
  enabled: boolean;
  dataset_id: string | null;
  page_id: string | null;
  waba_id: string | null;
  qualified_stage_ids: string[];
  send_lead_submitted: boolean;
  send_purchase: boolean;
  send_without_ad_click: boolean;
  test_event_code: string | null;
}

export interface MetaConversionEvent {
  id: string;
  lead_id: string;
  event_name: "LeadSubmitted" | "QualifiedLead" | "Purchase";
  status: "pending" | "sent" | "skipped" | "error";
  attempts: number;
  detail: string | null;
  created_at: string;
  sent_at: string | null;
  leads?: { nome: string } | null;
}

export type MetaConversionSettingsInput = Omit<MetaConversionSettings, "user_id">;

// Tabelas novas ainda fora dos tipos gerados pela Lovable.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const table = (name: string) => (supabase as any).from(name);

/** Configuração do envio de leads qualificados para a Meta da conta em uso (admin edita). */
export const useMetaConversionSettings = () => {
  const userId = useEffectiveUserId();
  return useQuery({
    queryKey: ["meta-conversion-settings", userId],
    enabled: !!userId,
    queryFn: async (): Promise<MetaConversionSettings | null> => {
      const { data, error } = await table("meta_conversion_settings").select("*").eq("user_id", userId).maybeSingle();
      if (error) throw error;
      return data ?? null;
    },
  });
};

export const useSaveMetaConversionSettings = () => {
  const userId = useEffectiveUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: MetaConversionSettingsInput) => {
      const { data: auth } = await supabase.auth.getUser();
      const { error } = await table("meta_conversion_settings").upsert({
        ...input,
        user_id: userId,
        updated_at: new Date().toISOString(),
        updated_by: auth.user?.id ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["meta-conversion-settings", userId] });
      toast.success("Configuração da Meta salva");
    },
    onError: () => toast.error("Não foi possível salvar. Só o administrador altera essa configuração."),
  });
};

/** Últimos eventos enviados (ou na fila) para a Meta. */
export const useMetaConversionEvents = () => {
  const userId = useEffectiveUserId();
  return useQuery({
    queryKey: ["meta-conversion-events", userId],
    enabled: !!userId,
    queryFn: async (): Promise<MetaConversionEvent[]> => {
      const { data, error } = await table("meta_conversion_events")
        .select("id, lead_id, event_name, status, attempts, detail, created_at, sent_at, leads(nome)")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return data ?? [];
    },
  });
};

/** Processa a fila desta conta agora, sem esperar o próximo ciclo automático. */
export const useProcessMetaConversions = () => {
  const userId = useEffectiveUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("meta-conversions", { body: { user_id: userId } });
      if (error) throw await edgeFunctionError(error, "Não foi possível enviar agora.");
      return data as { processed: number; sent: number; skipped: number; error: number };
    },
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["meta-conversion-events", userId] });
      toast.success(`Fila processada: ${r.sent} enviados, ${r.skipped} ignorados, ${r.error} com erro`);
    },
    onError: (e: Error) => toast.error(e.message),
  });
};
