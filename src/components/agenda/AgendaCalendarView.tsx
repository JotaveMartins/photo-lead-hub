import { useMemo, useState } from "react";
import { addDays, addMonths, format, isBefore, isSameDay, isSameMonth, isToday, startOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Clock, MapPin, Pencil, Plus, Trash2, User, Users, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { StatusBadge } from "@/components/ui/status-badge";
import { cn } from "@/lib/utils";
import { dayKey, eventsByDay, filterByPeople, monthGrid, weekDays, type AgendaEvent } from "@/lib/agendaCalendar";

export type CalendarEvent = AgendaEvent & {
  local?: string | null;
  clientes?: { nome: string } | null;
  services?: { nome: string } | null;
};

interface Props {
  events: CalendarEvent[];
  teamsByEvent: Record<string, { id: string; nome: string }[]>;
  teamMembers: { id: string; nome: string; ativo?: boolean }[];
  onEdit: (event: CalendarEvent) => void;
  onCreate: (date: Date) => void;
  onDelete: (id: string) => void;
}

type Mode = "mes" | "semana";
const MAX_CHIPS = 3;

const timeRange = (e: CalendarEvent) => {
  const start = format(new Date(e.data_evento), "HH:mm");
  return e.data_fim ? `${start} às ${format(new Date(e.data_fim), "HH:mm")}` : start;
};

const statusOf = (e: CalendarEvent) => {
  const d = startOfDay(new Date(e.data_evento));
  const today = startOfDay(new Date());
  if (isBefore(d, today)) return { label: "Realizado", tone: "neutral" as const };
  if (isSameDay(d, today)) return { label: "Hoje", tone: "success" as const };
  return { label: "Agendado", tone: "info" as const };
};

const AgendaCalendarView = ({ events, teamsByEvent, teamMembers, onEdit, onCreate, onDelete }: Props) => {
  const [mode, setMode] = useState<Mode>("mes");
  const [cursor, setCursor] = useState(() => new Date());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<Date>(() => new Date());
  const [people, setPeople] = useState<string[]>([]);

  const visible = useMemo(() => filterByPeople(events, people, teamsByEvent), [events, people, teamsByEvent]);
  const byDay = useMemo(() => eventsByDay(visible), [visible]);
  const days = mode === "mes" ? monthGrid(cursor) : weekDays(cursor);
  const selected = visible.find((e) => e.id === selectedId) ?? null;
  const dayEvents = byDay.get(dayKey(selectedDay)) ?? [];

  const move = (dir: 1 | -1) => setCursor((c) => (mode === "mes" ? addMonths(c, dir) : addDays(c, 7 * dir)));
  const goToday = () => { const t = new Date(); setCursor(t); setSelectedDay(t); setSelectedId(null); };
  const label = mode === "mes"
    ? format(cursor, "MMMM 'de' yyyy", { locale: ptBR })
    : `${format(days[0], "d 'de' MMM", { locale: ptBR })} a ${format(days[6], "d 'de' MMM", { locale: ptBR })}`;
  const togglePerson = (id: string) => setPeople((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const pickDay = (d: Date) => { setSelectedDay(d); setSelectedId(null); };
  const pickEvent = (e: CalendarEvent) => { setSelectedId(e.id); setSelectedDay(new Date(e.data_evento)); };

  const chip = (e: CalendarEvent, compact = true) => (
    <button
      key={e.id}
      type="button"
      onClick={(ev) => { ev.stopPropagation(); pickEvent(e); }}
      className={cn(
        "w-full text-left rounded-md border-l-[3px] border-l-primary bg-primary/10 hover:bg-primary/20 transition-colors",
        compact ? "px-1.5 py-1 text-[11px] leading-tight truncate" : "px-2 py-2 text-xs",
        selectedId === e.id && "ring-1 ring-primary",
      )}
    >
      <span className="font-semibold">{format(new Date(e.data_evento), "HH:mm")}</span> {e.titulo}
      {!compact && (
        <span className="block mt-0.5 text-muted-foreground truncate">
          {e.clientes?.nome ?? ""}{e.local ? `${e.clientes?.nome ? " · " : ""}${e.local}` : ""}
        </span>
      )}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" className="h-10" onClick={goToday}>Hoje</Button>
          <Button variant="outline" size="icon" className="h-10 w-10" aria-label={mode === "mes" ? "Mês anterior" : "Semana anterior"} onClick={() => move(-1)}><ChevronLeft className="w-4 h-4" /></Button>
          <Button variant="outline" size="icon" className="h-10 w-10" aria-label={mode === "mes" ? "Próximo mês" : "Próxima semana"} onClick={() => move(1)}><ChevronRight className="w-4 h-4" /></Button>
          <h2 className="text-lg font-semibold text-foreground first-letter:uppercase">{label}</h2>
        </div>
        <div className="flex gap-1 p-1 rounded-lg bg-muted/50 border border-border" role="group" aria-label="Período">
          {(["mes", "semana"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
              className={cn("min-h-9 px-4 rounded-md text-sm font-medium transition-colors", mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              {m === "mes" ? "Mês" : "Semana"}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-4 items-start">
        {/* Filtros */}
        <aside className="flex-1 basis-48 max-w-[220px] min-w-[180px] space-y-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Responsável</p>
          {[{ id: "eu", nome: "Eu mesmo" }, ...teamMembers.filter((m) => m.ativo !== false)].map((m) => (
            <label key={m.id} className="flex items-center gap-2 min-h-8 text-sm cursor-pointer">
              <Checkbox checked={people.includes(m.id)} onCheckedChange={() => togglePerson(m.id)} />
              <span className="truncate">{m.nome}</span>
            </label>
          ))}
          {people.length > 0 && (
            <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => setPeople([])}>Mostrar todos</button>
          )}
          <p className="text-xs text-muted-foreground pt-2 border-t border-border">{visible.length} evento(s) no filtro</p>
        </aside>

        {/* Calendário */}
        <div className="flex-[999_1_560px] min-w-0 rounded-xl border border-border bg-card overflow-hidden">
          <div className="grid grid-cols-7 border-b border-border">
            {["seg", "ter", "qua", "qui", "sex", "sáb", "dom"].map((d) => (
              <div key={d} className="px-2 py-2 text-center text-xs font-medium text-muted-foreground">{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((d) => {
              const list = byDay.get(dayKey(d)) ?? [];
              const outside = mode === "mes" && !isSameMonth(d, cursor);
              const isSel = isSameDay(d, selectedDay);
              return (
                <div
                  key={dayKey(d)}
                  className={cn(
                    "group relative border-r border-b border-border p-1.5 flex flex-col gap-1",
                    mode === "mes" ? "min-h-[112px]" : "min-h-[360px]",
                    outside && "bg-muted/20",
                    isSel && "bg-primary/5",
                  )}
                  onClick={() => pickDay(d)}
                >
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={(ev) => { ev.stopPropagation(); pickDay(d); }}
                      className={cn(
                        "h-7 min-w-7 px-1.5 rounded-full text-xs font-semibold",
                        isToday(d) ? "bg-primary text-primary-foreground" : outside ? "text-muted-foreground/60" : "text-foreground",
                      )}
                      aria-label={format(d, "d 'de' MMMM", { locale: ptBR })}
                    >
                      {mode === "semana" ? format(d, "d/MM") : format(d, "d")}
                    </button>
                    <button
                      type="button"
                      aria-label={`Novo evento em ${format(d, "d 'de' MMMM", { locale: ptBR })}`}
                      onClick={(ev) => { ev.stopPropagation(); onCreate(d); }}
                      className="h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-muted"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {(mode === "mes" ? list.slice(0, MAX_CHIPS) : list).map((e) => chip(e, mode === "mes"))}
                  {mode === "mes" && list.length > MAX_CHIPS && (
                    <span className="text-[11px] text-muted-foreground px-1">+{list.length - MAX_CHIPS} evento(s)</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Painel do evento ou do dia */}
        <aside className="flex-1 basis-72 max-w-[340px] min-w-[260px] rounded-xl border border-border bg-card p-4 space-y-4">
          {selected ? (
            <>
              <div className="space-y-1">
                <StatusBadge tone={statusOf(selected).tone}>{statusOf(selected).label}</StatusBadge>
                <h3 className="pt-1 text-lg font-display font-semibold text-foreground">{selected.titulo}</h3>
                <p className="text-sm text-muted-foreground first-letter:uppercase">{format(new Date(selected.data_evento), "EEEE, d 'de' MMMM", { locale: ptBR })}</p>
              </div>
              <dl className="space-y-3 text-sm">
                <div className="flex gap-2"><Clock className="w-4 h-4 mt-0.5 text-muted-foreground shrink-0" /><dd>{timeRange(selected)}</dd></div>
                {selected.local && <div className="flex gap-2"><MapPin className="w-4 h-4 mt-0.5 text-muted-foreground shrink-0" /><dd>{selected.local}</dd></div>}
                {selected.clientes?.nome && <div className="flex gap-2"><User className="w-4 h-4 mt-0.5 text-muted-foreground shrink-0" /><dd>{selected.clientes.nome}</dd></div>}
                {selected.services?.nome && <div className="flex gap-2"><Wrench className="w-4 h-4 mt-0.5 text-muted-foreground shrink-0" /><dd>{selected.services.nome}</dd></div>}
                <div className="flex gap-2">
                  <Users className="w-4 h-4 mt-0.5 text-muted-foreground shrink-0" />
                  <dd>
                    {[selected.responsavel_proprio !== false ? "Eu mesmo" : null, ...(teamsByEvent[selected.id] ?? []).map((t) => t.nome)].filter(Boolean).join(", ") || "Sem responsável"}
                  </dd>
                </div>
              </dl>
              <div className="flex gap-2 pt-2 border-t border-border">
                <Button variant="outline" className="flex-1 gap-2" onClick={() => onDelete(selected.id)}><Trash2 className="w-4 h-4" />Excluir</Button>
                <Button className="flex-1 gap-2" onClick={() => onEdit(selected)}><Pencil className="w-4 h-4" />Editar</Button>
              </div>
              <button type="button" className="text-xs text-primary hover:underline" onClick={() => setSelectedId(null)}>Ver o dia inteiro</button>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-semibold text-foreground first-letter:uppercase">{format(selectedDay, "EEEE, d 'de' MMMM", { locale: ptBR })}</h3>
                <Button size="sm" variant="outline" className="h-9 gap-1" onClick={() => onCreate(selectedDay)}><Plus className="w-4 h-4" />Novo</Button>
              </div>
              {dayEvents.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  <CalendarIcon className="w-6 h-6 mx-auto mb-2 opacity-60" />
                  Nenhum evento neste dia.
                </div>
              ) : (
                <div className="space-y-2">{dayEvents.map((e) => chip(e, false))}</div>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
};

export default AgendaCalendarView;
