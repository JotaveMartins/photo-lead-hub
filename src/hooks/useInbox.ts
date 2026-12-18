import { useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { supabase } from "@/integrations/supabase/client";
import { useEffectiveUserId } from "@/hooks/useEffectiveUserId";
import { sortInboxMessages } from "@/lib/inboxMessageOrder";
import { toast } from "sonner";
import type { Database } from "@/integrations/supabase/types";
import { buildInboxMessageMatches, type InboxMessageMatch } from "@/lib/inboxMessageSearch";

export type InboxStatus = 'pending_ai' | 'open' | 'closed';

export const useInboxConversations = (status?: InboxStatus) => {
  const effectiveUserId = useEffectiveUserId();

  return useQuery({
    queryKey: ["inbox_conversations", effectiveUserId, status],
    queryFn: async () => {
      if (!effectiveUserId) return [];
      
      // Em páginas: há contas com mais de 1.000 conversas.
      return fetchAllRows((from, to) => {
        let query = supabase
          .from("inbox_conversations")
          .select("*, leads(nome, status)")
          .eq("user_id", effectiveUserId)
          .order("updated_at", { ascending: false })
          .order("id", { ascending: false });
        if (status) query = query.eq("status", status);
        return query.range(from, to);
      });
    },
    enabled: !!effectiveUserId,
  });
};

// Quantas mensagens mais recentes carregar por vez em uma conversa.
export const INBOX_MESSAGES_PAGE = 300;

export const useInboxMessages = (conversationId?: string, limit = INBOX_MESSAGES_PAGE) => {
  const queryClient = useQueryClient();
  const query = useQuery({
    // A chave não inclui o limite para as atualizações otimistas continuarem valendo.
    queryKey: ["inbox_messages", conversationId],
    queryFn: async () => {
      if (!conversationId) return [];

      // Busca as mais recentes primeiro (conversas longas passam de 1.000 mensagens),
      // depois exibe na ordem original de envio.
      const { data, error } = await supabase
        .from("inbox_messages")
        .select("*")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: false })
        .limit(limit);

      if (error) throw error;
      return sortInboxMessages((data ?? []).reverse());
    },
    enabled: !!conversationId,
    // Fallback polling in case realtime isn't delivering (e.g. table not in publication)
    refetchInterval: 5000,
  });
  const firstLimit = useRef(limit);
  useEffect(() => {
    if (limit !== firstLimit.current) queryClient.invalidateQueries({ queryKey: ["inbox_messages", conversationId] });
    firstLimit.current = limit;
  }, [limit, conversationId, queryClient]);
  const loaded = query.data?.length ?? 0;
  return { ...query, hasOlder: loaded >= limit };
};

export const useUpdateConversation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...updates }: { id: string; status?: InboxStatus; lead_id?: string | null; assigned_to?: string | null; ai_enabled?: boolean | null }) => {
      const { data, error } = await supabase
        .from("inbox_conversations")
        .update(updates)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inbox_conversations"] });
    },
  });
};

export interface SendInboxMessageParams {
  conversationId: string;
  number: string;
  jid?: string | null;
  instanceId: string;
  text?: string;
  type?: 'text' | 'image' | 'video' | 'audio' | 'document';
  mediaBase64?: string;
  mediaFilename?: string;
  mediaMimeType?: string;
  mediaUrl?: string;
}

export const useSendInboxMessage = () => {
  const queryClient = useQueryClient();
  const effectiveUserId = useEffectiveUserId();

  return useMutation({
    onMutate: async (newMessage: SendInboxMessageParams) => {
      await queryClient.cancelQueries({ queryKey: ["inbox_messages", newMessage.conversationId] });
      await queryClient.cancelQueries({ queryKey: ["inbox_conversations"] });

      const previousMessages = queryClient.getQueryData<any[]>(["inbox_messages", newMessage.conversationId]);
      const previousConversations = queryClient.getQueryData<any[]>(["inbox_conversations"]);

      const msgType = newMessage.type || 'text';
      const displayBody = newMessage.text || (msgType !== 'text' ? `[${msgType}]` : '');

      queryClient.setQueryData<any[]>(["inbox_messages", newMessage.conversationId], (old = []) => [
        ...old,
        {
          id: Math.random().toString(36).substring(7),
          conversation_id: newMessage.conversationId,
          body: displayBody,
          direction: 'outbound',
          timestamp: new Date().toISOString(),
          read: true,
          type: msgType,
          media_url: newMessage.mediaUrl || null,
          media_filename: newMessage.mediaFilename || null,
          media_mime_type: newMessage.mediaMimeType || null,
        }
      ]);

      queryClient.setQueryData<any[]>(["inbox_conversations"], (old = []) =>
        old.map(conv => conv.id === newMessage.conversationId
          ? { ...conv, last_message: displayBody, status: 'open', updated_at: new Date().toISOString() }
          : conv
        )
      );

      return { previousMessages, previousConversations };
    },
    onError: (err, newMessage, context: any) => {
      queryClient.setQueryData(["inbox_messages", newMessage.conversationId], context?.previousMessages);
      queryClient.setQueryData(["inbox_conversations"], context?.previousConversations);
      toast.error("Erro ao enviar mensagem.");
    },
    mutationFn: async (params: SendInboxMessageParams) => {
      const msgType = params.type || 'text';
      const { data, error: functionError } = await supabase.functions.invoke('send-whatsapp-message', {
        body: {
          instance_id: params.instanceId,
          phone_number: params.number,
          jid: params.jid || undefined,
          type: msgType,
          content: params.text || '',
          media_base64: params.mediaBase64 || undefined,
          media_filename: params.mediaFilename || undefined,
          media_mime_type: params.mediaMimeType || undefined,
          lead_id: null,
          sent_by: 'human',
        }
      });

      if (functionError) {
        // supabase.functions.invoke devolve uma mensagem genérica ("non-2xx
        // status code"); extrai o erro real retornado pela Edge Function.
        let detail = functionError.message;
        try {
          const body = await (functionError as any).context?.json?.();
          if (body?.error) detail = body.error;
        } catch { /* mantém a mensagem genérica */ }
        throw new Error(detail);
      }
      // A função pode retornar 200 com { error } em alguns fluxos.
      if (data?.error) throw new Error(data.error);

      // Capture the WhatsApp message id returned by Evolution so the webhook
      // (which echoes the same message back) can dedupe by whatsapp_message_id
      // instead of inserting a second copy.
      const evoMsgId: string | null =
        data?.result?.key?.id ??
        data?.result?.messageId ??
        null;

      const { error: insertError } = await supabase
        .from("inbox_messages")
        .insert({
          conversation_id: params.conversationId,
          user_id: effectiveUserId!,
          body: params.text || null,
          direction: 'outbound',
          read: true,
          type: msgType,
          media_url: params.mediaUrl || null,
          media_filename: params.mediaFilename || null,
          media_mime_type: params.mediaMimeType || null,
          whatsapp_message_id: evoMsgId,
        });

      if (insertError) throw insertError;

      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["inbox_messages", variables.conversationId] });
      queryClient.invalidateQueries({ queryKey: ["inbox_conversations"] });
    },
  });
};

export const useInboxTriggers = () => {
  const effectiveUserId = useEffectiveUserId();

  return useQuery({
    queryKey: ["inbox_triggers", effectiveUserId],
    queryFn: async () => {
      if (!effectiveUserId) return [];
      const { data, error } = await supabase
        .from("inbox_triggers")
        .select("*")
        .eq("user_id", effectiveUserId);
      if (error) throw error;
      return data;
    },
    enabled: !!effectiveUserId,
  });
};

export const useCreateInboxTrigger = () => {
  const queryClient = useQueryClient();
  const effectiveUserId = useEffectiveUserId();

  return useMutation({
    mutationFn: async ({ keyword, origem, subcanal, campanha }: { keyword: string; origem?: string | null; subcanal?: string | null; campanha?: string | null }) => {
      const { data, error } = await supabase
        .from("inbox_triggers")
        .insert({ keyword, origem: origem || null, subcanal: subcanal || null, campanha: campanha || null, user_id: effectiveUserId! })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inbox_triggers"] });
      toast.success("Trigger criado com sucesso!");
    },
    onError: (error: any) => {
      toast.error(error?.message || "Erro ao criar trigger.");
    },
  });
};

export const useMarkConversationRead = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("inbox_conversations")
        .update({ unread_count: 0 })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inbox_conversations"] });
    },
  });
};

export const useInboxTotalUnread = () => {
  const effectiveUserId = useEffectiveUserId();
  return useQuery({
    queryKey: ["inbox_total_unread", effectiveUserId],
    queryFn: async () => {
      if (!effectiveUserId) return 0;
      const { data } = await supabase
        .from("inbox_conversations")
        .select("unread_count")
        .eq("user_id", effectiveUserId)
        .neq("status", "closed");
      return (data || []).reduce((sum, c) => sum + (c.unread_count || 0), 0);
    },
    enabled: !!effectiveUserId,
    refetchInterval: 30_000,
  });
};

export const useLeadUnreadCounts = () => {
  const effectiveUserId = useEffectiveUserId();
  const queryClient = useQueryClient();

  // Realtime invalidation
  if (typeof window !== "undefined") {
    // noop here; subscription handled in a separate effect-friendly hook
  }

  return useQuery({
    queryKey: ["lead_unread_counts", effectiveUserId],
    queryFn: async () => {
      if (!effectiveUserId) return {} as Record<string, number>;
      const { data, error } = await supabase
        .from("inbox_conversations")
        .select("lead_id, unread_count")
        .eq("user_id", effectiveUserId)
        .not("lead_id", "is", null)
        .gt("unread_count", 0);
      if (error) throw error;
      const map: Record<string, number> = {};
      (data || []).forEach((row: any) => {
        if (!row.lead_id) return;
        map[row.lead_id] = (map[row.lead_id] || 0) + (row.unread_count || 0);
      });
      return map;
    },
    enabled: !!effectiveUserId,
    refetchInterval: 30_000,
  });
};

export const useConversationNotes = (conversationId?: string) => {
  return useQuery({
    queryKey: ["inbox_notes", conversationId],
    queryFn: async () => {
      if (!conversationId) return [];
      const { data, error } = await (supabase as any)
        .from("inbox_messages")
        .select("*")
        .eq("conversation_id", conversationId)
        .eq("is_note", true)
        .order("timestamp", { ascending: true });
      if (error) throw error;
      return data || [];
    },
    enabled: !!conversationId,
  });
};

// Erro do PostgREST quando a função de busca ainda não foi instalada no banco.
const isMissingSearchFunction = (error: { code?: string } | null) =>
  error?.code === "PGRST202" || error?.code === "42883";

export const useInboxMessageSearch = (term: string) => {
  const effectiveUserId = useEffectiveUserId();
  const trimmed = term.trim();
  return useQuery({
    queryKey: ["inbox_message_search", effectiveUserId, trimmed],
    queryFn: async () => {
      if (!effectiveUserId || trimmed.length < 2) return new Map<string, InboxMessageMatch>();
      // Busca no banco: rápida, ignora acentos e confere o acesso uma vez só.
      const { data, error } = await (supabase.rpc as any)("search_inbox_messages", {
        p_user_id: effectiveUserId,
        p_term: trimmed,
      });
      if (!error) return buildInboxMessageMatches((data ?? []) as any[]);
      if (!isMissingSearchFunction(error)) throw error;
      // Reserva enquanto a migração da busca não foi aplicada.
      const escaped = trimmed.replace(/[%_\\]/g, (m) => `\\${m}`);
      const fallback = await supabase
        .from("inbox_messages")
        .select("conversation_id, body, timestamp, created_at")
        .eq("user_id", effectiveUserId)
        .ilike("body", `%${escaped}%`)
        .order("created_at", { ascending: false })
        .limit(500);
      if (fallback.error) throw fallback.error;
      return buildInboxMessageMatches(fallback.data ?? []);
    },
    enabled: !!effectiveUserId && trimmed.length >= 2,
    staleTime: 30_000,
    retry: false,
  });
};

export const useAddConversationNote = () => {
  const queryClient = useQueryClient();
  const effectiveUserId = useEffectiveUserId();
  return useMutation({
    mutationFn: async ({ conversationId, body }: { conversationId: string; body: string }) => {
      const { error } = await supabase.from("inbox_messages").insert({
        conversation_id: conversationId,
        user_id: effectiveUserId!,
        body,
        direction: "outbound",
        read: true,
        is_note: true,
      } as any);
      if (error) throw error;
    },
    onSuccess: (_, { conversationId }) => {
      queryClient.invalidateQueries({ queryKey: ["inbox_notes", conversationId] });
      toast.success("Nota interna salva.");
    },
  });
};
