import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEffectiveUserId } from "@/hooks/useEffectiveUserId";
import { showsEntregas } from "@/lib/businessSegments";

export interface BusinessSegmentState {
  segmento: string | null;
  usa_entregas: boolean | null;
}

export const useBusinessSegment = () => {
  const userId = useEffectiveUserId();
  const query = useQuery({
    queryKey: ["business_segment", userId],
    enabled: !!userId,
    queryFn: async (): Promise<BusinessSegmentState> => {
      const { data, error } = await supabase
        .from("profiles")
        .select("segmento, usa_entregas")
        .eq("user_id", userId!)
        .maybeSingle();
      if (error) throw error;
      return { segmento: data?.segmento ?? null, usa_entregas: data?.usa_entregas ?? null };
    },
  });
  const state = query.data;
  return {
    ...query,
    segmento: state?.segmento ?? null,
    usaEntregas: state?.usa_entregas ?? null,
    showEntregas: showsEntregas(state?.segmento, state?.usa_entregas),
  };
};

export const useUpdateBusinessSegment = () => {
  const userId = useEffectiveUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (patch: BusinessSegmentState) => {
      const { error } = await supabase.from("profiles").update(patch).eq("user_id", userId!);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["business_segment", userId] }),
  });
};
