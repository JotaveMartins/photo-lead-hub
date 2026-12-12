import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useEffectiveUserId } from "@/hooks/useEffectiveUserId";
import type { Database } from "@/integrations/supabase/types";

export type EquipamentoRow = Database["public"]["Tables"]["equipamentos"]["Row"];
export type AlocacaoRow = Database["public"]["Tables"]["equipamento_alocacoes"]["Row"];
export type EquipamentoInput = Pick<EquipamentoRow, "nome" | "categoria" | "quantidade" | "montagem_min" | "desmontagem_min" | "observacoes">;
export type AlocacaoInput = Pick<AlocacaoRow, "equipamento_id" | "event_id" | "quantidade" | "inicio" | "fim" | "situacao" | "observacoes">;

export const useEquipamentos = () => {
  const userId = useEffectiveUserId();
  return useQuery({
    queryKey: ["equipamentos", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("equipamentos")
        .select("*")
        .eq("user_id", userId!)
        .is("deleted_at", null)
        .order("nome");
      if (error) throw error;
      return data;
    },
  });
};

export const useSaveEquipamento = () => {
  const userId = useEffectiveUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...input }: EquipamentoInput & { id?: string }) => {
      const { error } = id
        ? await supabase.from("equipamentos").update({ ...input, updated_at: new Date().toISOString() }).eq("id", id)
        : await supabase.from("equipamentos").insert({ ...input, user_id: userId! });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["equipamentos"] }); toast.success("Equipamento salvo."); },
    onError: () => toast.error("Não foi possível salvar o equipamento."),
  });
};

export const useDeleteEquipamento = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("equipamentos").update({ deleted_at: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["equipamentos"] }); toast.success("Equipamento excluído."); },
    onError: () => toast.error("Não foi possível excluir o equipamento."),
  });
};

/** Alocações que encostam no período (com folga de 2 dias para montagem e desmontagem). */
export const useAlocacoes = (from: Date, to: Date) => {
  const userId = useEffectiveUserId();
  const fromIso = new Date(from.getTime() - 2 * 86_400_000).toISOString();
  const toIso = new Date(to.getTime() + 2 * 86_400_000).toISOString();
  return useQuery({
    queryKey: ["equipamento_alocacoes", userId, fromIso, toIso],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("equipamento_alocacoes")
        .select("*, events(titulo)")
        .eq("user_id", userId!)
        .lt("inicio", toIso)
        .gt("fim", fromIso)
        .order("inicio");
      if (error) throw error;
      return data;
    },
  });
};

export const useCreateAlocacao = () => {
  const userId = useEffectiveUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: AlocacaoInput) => {
      const { error } = await supabase.from("equipamento_alocacoes").insert({ ...input, user_id: userId! });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["equipamento_alocacoes"] }); toast.success("Alocação salva."); },
    onError: () => toast.error("Não foi possível salvar a alocação."),
  });
};

export const useDeleteAlocacao = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("equipamento_alocacoes").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["equipamento_alocacoes"] }); toast.success("Alocação removida."); },
    onError: () => toast.error("Não foi possível remover a alocação."),
  });
};
