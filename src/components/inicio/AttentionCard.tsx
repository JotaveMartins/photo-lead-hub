import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { isBefore, startOfDay } from "date-fns";
import { AlarmClock, CheckCircle2, MessageCircle, Hourglass, ListTodo, ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useEffectiveUserId } from "@/hooks/useEffectiveUserId";
import { usePipelineStages } from "@/hooks/usePipelineStages";
import { useAllPendingTasks } from "@/hooks/useLeadTasks";
import { parseLocalDate } from "@/lib/utils";
import { STALE_LEAD_DAYS, staleCutoff, waitingLabel, waitingTone } from "@/lib/attention";

type Tab = "conversas" | "parados" | "atrasadas";
const LIMIT = 8;

const toneClass = {
  normal: "text-muted-foreground",
  warning: "text-amber-500",
  urgent: "text-destructive",
} as const;

const Row = ({ title, subtitle, right, rightClass, onClick }: { title: string; subtitle?: string | null; right: string; rightClass?: string; onClick: () => void }) => (
  <button onClick={onClick} className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg hover:bg-muted/50 transition-colors text-left">
    <div className="min-w-0">
      <p className="text-sm font-medium text-foreground truncate">{title}</p>
      {subtitle && <p className="text-xs text-muted-foreground truncate">{subtitle}</p>}
    </div>
    <span className={`text-xs font-semibold whitespace-nowrap ${rightClass ?? "text-muted-foreground"}`}>{right}</span>
  </button>
);

/**
 * "Precisa de você agora": o que o cliente deve resolver primeiro ao abrir o CRM.
 * Conversas esperando resposta, leads parados no funil e tarefas atrasadas.
 */
const AttentionCard = () => {
  const navigate = useNavigate();
  const userId = useEffectiveUserId();
  const { openStages } = usePipelineStages();
  const openStageIds = useMemo(() => openStages.map((s) => s.id), [openStages]);
  const { data: pendingTasks = [] } = useAllPendingTasks();
  const [tab, setTab] = useState<Tab>("conversas");

  const waiting = useQuery({
    queryKey: ["attention", "waiting", userId],
    enabled: !!userId,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, count, error } = await supabase
        .from("inbox_conversations")
        .select("id, contact_name, contact_number, last_message, updated_at", { count: "exact" })
        .eq("user_id", userId!)
        .gt("unread_count", 0)
        .neq("status", "closed")
        .or("is_group.is.null,is_group.eq.false")
        .order("updated_at", { ascending: true })
        .limit(LIMIT);
      if (error) throw error;
      return { rows: data ?? [], count: count ?? 0 };
    },
  });

  const stale = useQuery({
    queryKey: ["attention", "stale", userId, openStageIds],
    enabled: !!userId && openStageIds.length > 0,
    queryFn: async () => {
      const { data, count, error } = await supabase
        .from("leads")
        .select("id, nome, stage_id, updated_at", { count: "exact" })
        .eq("user_id", userId!)
        .is("deleted_at", null)
        .in("stage_id", openStageIds)
        .lt("updated_at", staleCutoff())
        .order("updated_at", { ascending: false })
        .limit(LIMIT);
      if (error) throw error;
      return { rows: data ?? [], count: count ?? 0 };
    },
  });

  const today = startOfDay(new Date());
  const overdue = pendingTasks.filter((t) => isBefore(parseLocalDate(t.due_date), today));
  const stageName = (id: string | null) => openStages.find((s) => s.id === id)?.name;

  const counts = { conversas: waiting.data?.count ?? 0, parados: stale.data?.count ?? 0, atrasadas: overdue.length };
  const total = counts.conversas + counts.parados + counts.atrasadas;

  const tabs: { key: Tab; label: string; icon: typeof MessageCircle }[] = [
    { key: "conversas", label: "Esperando resposta", icon: MessageCircle },
    { key: "parados", label: "Leads parados", icon: Hourglass },
    { key: "atrasadas", label: "Tarefas atrasadas", icon: ListTodo },
  ];

  const seeAll = () => {
    if (tab === "conversas") navigate("/inbox");
    else if (tab === "parados") navigate("/leads");
    else navigate("/tarefas?filter=overdue");
  };

  let body: React.ReactNode;
  if (tab === "conversas") {
    const rows = waiting.data?.rows ?? [];
    body = rows.length === 0 ? null : rows.map((c) => (
      <Row key={c.id} title={c.contact_name || c.contact_number} subtitle={c.last_message}
        right={waitingLabel(c.updated_at)} rightClass={toneClass[waitingTone(c.updated_at)]}
        onClick={() => navigate(`/inbox?c=${c.id}`)} />
    ));
  } else if (tab === "parados") {
    const rows = stale.data?.rows ?? [];
    body = rows.length === 0 ? null : rows.map((l) => (
      <Row key={l.id} title={l.nome || "Lead sem nome"} subtitle={stageName(l.stage_id)}
        right={`parado há ${waitingLabel(l.updated_at)}`} onClick={() => navigate(`/leads?open=${l.id}`)} />
    ));
  } else {
    body = overdue.length === 0 ? null : overdue.slice(0, LIMIT).map((t) => (
      <Row key={t.id} title={t.title} subtitle={t.clientes?.nome ?? t.leads?.nome}
        right={`venceu há ${waitingLabel(parseLocalDate(t.due_date))}`} rightClass="text-destructive"
        onClick={() => t.cliente_id ? navigate(`/clientes/${t.cliente_id}?tab=tarefas`) : t.lead_id ? navigate(`/leads?open=${t.lead_id}`) : navigate("/tarefas?filter=overdue")} />
    ));
  }

  const emptyText = {
    conversas: "Nenhuma conversa esperando resposta.",
    parados: `Nenhum lead parado há mais de ${STALE_LEAD_DAYS} dias.`,
    atrasadas: "Nenhuma tarefa atrasada.",
  }[tab];

  return (
    <section aria-label="Precisa de você agora" className="bg-card border border-border rounded-xl mb-5 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-border/60">
        <div className="flex items-center gap-2.5">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${total ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}>
            {total ? <AlarmClock className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          </div>
          <div>
            <h3 className="font-display font-semibold text-foreground">Precisa de você agora</h3>
            <p className="text-xs text-muted-foreground">
              {total ? "Comece por aqui: quem espera mais aparece primeiro." : "Tudo em dia. Nenhuma pendência urgente."}
            </p>
          </div>
        </div>
        <button onClick={seeAll} className="text-xs font-medium text-primary hover:underline flex items-center gap-1">
          Ver todos <ArrowRight className="w-3 h-3" />
        </button>
      </div>
      <div className="px-4 pt-3 flex flex-wrap gap-1.5" role="tablist">
        {tabs.map(({ key, label, icon: Icon }) => (
          <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${tab === key ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"}`}>
            <Icon className="w-3.5 h-3.5" /> {label}
            <span className={`min-w-5 px-1.5 rounded-full text-[10px] font-bold ${counts[key] ? "bg-destructive text-destructive-foreground" : "bg-muted text-muted-foreground"}`}>{counts[key]}</span>
          </button>
        ))}
      </div>
      <div className="p-2 pb-3">
        {body ?? <p className="text-sm text-muted-foreground px-3 py-6 text-center">{emptyText}</p>}
      </div>
    </section>
  );
};

export default AttentionCard;
