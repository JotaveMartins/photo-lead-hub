import { PageHeader } from "@/components/ui/page-header";
import { ErrorState } from "@/components/ui/error-state";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { FormActions } from "@/components/ui/form-actions";
import { Checkbox } from "@/components/ui/checkbox";
import DatePickerField from "@/components/DatePickerField";
import { useState, useMemo, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { Calendar as CalendarIcon, Plus, Trash2, Pencil, MapPin, List, ArrowUpDown, HardHat, UserPlus } from "lucide-react";
import ClienteSearchSelect from "@/components/ClienteSearchSelect";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import TimePickerField from "@/components/TimePickerField";
import { Label } from "@/components/ui/label";
import GenericTrashBin from "@/components/GenericTrashBin";
import GoogleCalendarStatusBadge from "@/components/integracoes/GoogleCalendarStatusBadge";
import { useEvents, useCreateEvent, useUpdateEvent, useDeleteEvent, useDeletedEvents, useRestoreEvent, usePermanentDeleteEvent } from "@/hooks/useEvents";
import { useClientes } from "@/hooks/useClientes";
import { useServices } from "@/hooks/useServices";
import { useTeamMembers, useEventTeamMembers, useReplaceEventTeam, useAllEventTeams } from "@/hooks/useTeamMembers";
import TeamMemberModal from "@/components/equipe/TeamMemberModal";
import EquipeSection from "@/components/equipe/EquipeSection";
import ServiceModal from "@/components/ServiceModal";
import { Switch } from "@/components/ui/switch";
import { format, isSameDay, isBefore, startOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { cn, normalizeText, parseLocalDate } from "@/lib/utils";

type FilterKey = "todos" | "proximos" | "passados";
type SortDir = "asc" | "desc";

// Inline service selector that matches the NovaCobrancaModal pattern
const ServiceInlineSelect = ({
  services,
  selectedId,
  onSelect,
  onNewService,
}: {
  services: { id: string; nome: string; ativo: boolean }[];
  selectedId: string;
  onSelect: (id: string) => void;
  onNewService: () => void;
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const selected = services.find((s) => s.id === selectedId);
  const filtered = services.filter((s) => s.ativo && (!search || s.nome.toLowerCase().includes(search.toLowerCase())));

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={`flex h-10 w-full items-center justify-between rounded-md border border-input bg-muted px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 ${selected ? "text-foreground" : "text-muted-foreground"}`}
      >
        {selected ? selected.nome : "Selecione um serviço"}
        <svg className="h-4 w-4 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
      </button>
      {open && (
        <div className="absolute z-50 mt-1 w-full rounded-md border border-border bg-popover shadow-lg">
          <div className="p-2">
            <input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar serviço..."
              className="w-full rounded-md border border-input bg-muted px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>
          <div className="max-h-56 overflow-y-auto">
            {filtered.length > 0 ? (
              filtered.map((sv) => (
                <button
                  type="button"
                  key={sv.id}
                  onClick={() => { onSelect(sv.id); setOpen(false); setSearch(""); }}
                  className="w-full px-3 py-2 text-left text-sm hover:bg-muted transition-colors"
                >
                  <span className="text-foreground">{sv.nome}</span>
                </button>
              ))
            ) : (
              <p className="px-3 py-2 text-sm text-muted-foreground text-center">Nenhum serviço encontrado</p>
            )}
          </div>
          <div className="border-t border-border p-1.5">
            <button
              type="button"
              onClick={() => { setOpen(false); onNewService(); }}
              className="w-full flex items-center justify-center gap-1.5 px-2 py-1.5 text-xs rounded-md hover:bg-muted text-foreground transition-colors"
            >
              <Plus className="h-3.5 w-3.5" /> Novo serviço
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const AgendaPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<any>(null);
  const [titulo, setTitulo] = useState("");
  const [local, setLocal] = useState("");
  const [selectedClienteId, setSelectedClienteId] = useState("");
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [hora, setHora] = useState("10:00");
  const [horaFim, setHoraFim] = useState("11:00");
  const [modalDate, setModalDate] = useState<Date | undefined>(undefined);
  const [viewMode, setViewMode] = useState<"calendar" | "list">("calendar");
  const [filter, setFilter] = useState<FilterKey>("proximos");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [searchQuery, setSearchQuery] = useState("");
  const [responsavelProprio, setResponsavelProprio] = useState(true);
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [serviceModalOpen, setServiceModalOpen] = useState(false);

  const { data: events = [], isError: eventsError, refetch: refetchEvents } = useEvents();
  const { data: deletedEvents = [] } = useDeletedEvents();
  const { data: clientes = [] } = useClientes();
  const { data: services = [] } = useServices();
  const { data: teamMembers = [] } = useTeamMembers();
  const { data: editingTeam = [] } = useEventTeamMembers(editingEvent?.id);
  const { data: allEventTeams = {} } = useAllEventTeams();
  const replaceTeam = useReplaceEventTeam();
  const createEvent = useCreateEvent();
  const updateEvent = useUpdateEvent();
  const deleteEvent = useDeleteEvent();
  const restoreEvent = useRestoreEvent();
  const permanentDeleteEvent = usePermanentDeleteEvent();

  const today = startOfDay(new Date());

  // Open event by URL param (?open=<id>)
  useEffect(() => {
    const openId = searchParams.get("open");
    if (!openId || events.length === 0) return;
    const ev = events.find((e: any) => e.id === openId);
    if (ev) {
      openModal(ev);
      const next = new URLSearchParams(searchParams);
      next.delete("open");
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, events]);

  const filteredEvents = useMemo(() => {
    let filtered = [...events];

    if (filter === "proximos") {
      filtered = filtered.filter(e => !isBefore(new Date(e.data_evento), today));
    } else if (filter === "passados") {
      filtered = filtered.filter(e => isBefore(new Date(e.data_evento), today));
    }

    if (searchQuery.trim()) {
      const q = normalizeText(searchQuery);
      filtered = filtered.filter(e =>
        normalizeText(e.titulo).includes(q) ||
        normalizeText((e as any).clientes?.nome).includes(q) ||
        normalizeText((e as any).services?.nome).includes(q) ||
        normalizeText((e as any).local).includes(q) ||
        format(new Date(e.data_evento), "dd/MM/yyyy").includes(q)
      );
    }

    filtered.sort((a, b) => {
      const diff = new Date(a.data_evento).getTime() - new Date(b.data_evento).getTime();
      return sortDir === "asc" ? diff : -diff;
    });

    return filtered;
  }, [events, filter, searchQuery, sortDir, today]);

  const eventsForDate = events.filter((event) =>
    selectedDate && isSameDay(new Date(event.data_evento), selectedDate)
  );

  // Novo evento com cliente pré-selecionado (?novo=1&cliente=<id>) — usado pela ficha do cliente
  useEffect(() => {
    if (searchParams.get("novo") !== "1") return;
    const clienteId = searchParams.get("cliente") || "";
    openModal();
    if (clienteId) setTimeout(() => setSelectedClienteId(clienteId), 0);
    const next = new URLSearchParams(searchParams);
    next.delete("novo"); next.delete("cliente");
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const openModal = (event?: any) => {
    if (event) {
      setEditingEvent(event);
      setTitulo(event.titulo);
      setLocal((event as any).local || "");
      setSelectedClienteId(event.cliente_id || "");
      setSelectedServiceId(event.service_id || "");
      const eventDate = new Date(event.data_evento);
      setModalDate(eventDate);
      setHora(format(eventDate, "HH:mm"));
      if ((event as any).data_fim) {
        setHoraFim(format(new Date((event as any).data_fim), "HH:mm"));
      } else {
        const end = new Date(eventDate.getTime() + 60 * 60 * 1000);
        setHoraFim(format(end, "HH:mm"));
      }
      setResponsavelProprio(event.responsavel_proprio !== false);
    } else {
      setEditingEvent(null);
      setModalDate(selectedDate);
      resetForm();
    }
    setIsModalOpen(true);
  };

  // Load existing team for editing event
  useEffect(() => {
    if (editingEvent && editingTeam.length >= 0) {
      setSelectedTeamIds(editingTeam.map((t: any) => t.team_member_id));
    }
  }, [editingEvent, editingTeam]);

  const handleSaveEvent = async () => {
    if (!titulo.trim()) {
      toast.error("Preencha o título do evento");
      return;
    }
    const eventDateBase = modalDate || selectedDate;
    if (!eventDateBase) {
      toast.error("Selecione uma data");
      return;
    }

    const [hours, minutes] = hora.split(":").map(Number);
    const eventDate = new Date(eventDateBase);
    eventDate.setHours(hours, minutes, 0, 0);

    const [endHours, endMinutes] = (horaFim || "").split(":").map(Number);
    let endDate: Date | null = null;
    if (!isNaN(endHours) && !isNaN(endMinutes)) {
      endDate = new Date(eventDateBase);
      endDate.setHours(endHours, endMinutes, 0, 0);
      if (endDate.getTime() <= eventDate.getTime()) {
        endDate.setDate(endDate.getDate() + 1);
      }
    }

    const payload = {
      titulo: titulo.trim(),
      data_evento: eventDate.toISOString(),
      data_fim: endDate ? endDate.toISOString() : null,
      local: local.trim() || null,
      cliente_id: selectedClienteId || null,
      service_id: selectedServiceId || null,
      responsavel_proprio: responsavelProprio,
    };

    let savedId: string | null = null;
    if (editingEvent) {
      await updateEvent.mutateAsync({ id: editingEvent.id, ...(payload as any) });
      savedId = editingEvent.id;
    } else {
      const created = await createEvent.mutateAsync(payload as any);
      savedId = (created as any)?.id || null;
    }

    if (savedId) {
      await replaceTeam.mutateAsync({ eventId: savedId, memberIds: selectedTeamIds });
    }

    setIsModalOpen(false);
    resetForm();
  };

  const resetForm = () => {
    setTitulo("");
    setLocal("");
    setSelectedClienteId("");
    setSelectedServiceId("");
    setEditingEvent(null);
    setResponsavelProprio(true);
    setSelectedTeamIds([]);
    setHora("10:00");
    setHoraFim("11:00");
  };

  const handleServiceChange = (serviceId: string) => {
    setSelectedServiceId(serviceId);
    if (serviceId && !titulo.trim()) {
      const service = services.find((s) => s.id === serviceId);
      if (service) setTitulo(service.nome);
    }
  };

  const eventDates = events.map((e) => new Date(e.data_evento));

  const getEventStatus = (dataEvento: string) => {
    const eventDate = startOfDay(new Date(dataEvento));
    if (isBefore(eventDate, today)) return { label: "Realizado", tone: "neutral" as const };
    if (isSameDay(eventDate, today)) return { label: "Hoje", tone: "success" as const };
    return { label: "Agendado", tone: "info" as const };
  };

  const filters: { key: FilterKey; label: string }[] = [
    { key: "proximos", label: "Próximos" },
    { key: "passados", label: "Passados" },
    { key: "todos", label: "Todos" },
  ];

  const trashItems = deletedEvents.map(e => ({
    id: e.id,
    label: e.titulo,
    sublabel: format(new Date(e.data_evento), "dd/MM/yyyy HH:mm"),
    deleted_at: (e as any).deleted_at,
  }));

  const activeTab = searchParams.get("tab") === "equipe" ? "equipe" : "agenda";
  const setTab = (tab: "agenda" | "equipe") => {
    const next = new URLSearchParams(searchParams);
    if (tab === "equipe") next.set("tab", "equipe");
    else next.delete("tab");
    setSearchParams(next, { replace: true });
  };

  const tabsBar = (
    <div className="inline-flex items-center gap-1 p-1 mb-6 rounded-lg bg-muted/50 border border-border">
      {(["agenda", "equipe"] as const).map((t) => (
        <button
          key={t}
          onClick={() => setTab(t)}
          className={cn(
            "px-4 py-1.5 rounded-md text-sm font-medium transition-colors",
            activeTab === t
              ? "bg-primary text-primary-foreground shadow-glow"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {t === "agenda" ? "Agenda" : "Equipe"}
        </button>
      ))}
    </div>
  );

  if (activeTab === "equipe") {
    return (
      <>
        {tabsBar}
        <EquipeSection />
      </>
    );
  }

  return (
    <>
      {tabsBar}
      <PageHeader
        className="mb-6"
        title="Agenda"
        description={`${events.length} eventos · ${filteredEvents.length} exibidos`}
        secondaryActions={
          <>
            <GoogleCalendarStatusBadge />
            <GenericTrashBin
              items={trashItems}
              onRestore={(id) => restoreEvent.mutate(id)}
              onPermanentDelete={(id) => permanentDeleteEvent.mutate(id)}
              isRestoring={restoreEvent.isPending}
              entityName="evento"
            />
            <div className="flex rounded-lg border border-border overflow-hidden" role="group" aria-label="Modo de visualização">
              <Button variant={viewMode === "list" ? "default" : "ghost"} size="icon" className="h-10 w-10 rounded-none" aria-label="Ver em lista" title="Lista" aria-pressed={viewMode === "list"} onClick={() => setViewMode("list")}>
                <List className="w-4 h-4" />
              </Button>
              <Button variant={viewMode === "calendar" ? "default" : "ghost"} size="icon" className="h-10 w-10 rounded-none" aria-label="Ver em calendário" title="Calendário" aria-pressed={viewMode === "calendar"} onClick={() => setViewMode("calendar")}>
                <CalendarIcon className="w-4 h-4" />
              </Button>
            </div>
          </>
        }
        action={
          <Button onClick={() => openModal()} className="gap-2">
            <Plus className="w-4 h-4" />
            Novo Evento
          </Button>
        }
      />

      {viewMode === "list" ? (
        <>
          <div className="flex items-center gap-2 mb-4 flex-wrap">
            {filters.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={cn(
                  "px-3 py-1.5 rounded-md text-sm font-medium transition-colors",
                  filter === f.key
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                )}
              >
                {f.label}
              </button>
            ))}
            <SearchInput
              containerClassName="ml-auto w-64"
              placeholder="Buscar por evento, cliente, local, data..."
              value={searchQuery}
              onValueChange={setSearchQuery}
              className="h-8 bg-muted border-border text-sm"
            />
          </div>

          <div className="rounded-xl border border-border bg-card overflow-hidden">
            {eventsError ? (
              <ErrorState title="Não foi possível carregar os eventos" onRetry={() => refetchEvents()} />
            ) : filteredEvents.length === 0 ? (
              events.length === 0 ? (
                <EmptyState icon={CalendarIcon} title="Nenhum evento cadastrado" description="Crie o primeiro evento da sua agenda." action={<Button onClick={() => openModal()}><Plus className="w-4 h-4 mr-1" /> Novo Evento</Button>} />
              ) : (
                <EmptyState icon={CalendarIcon} title="Nenhum evento encontrado" description="Ajuste os filtros ou a busca." />
              )
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="border-border bg-muted/30">
                    <TableHead className="font-medium">Evento</TableHead>
                    <TableHead className="font-medium">Cliente</TableHead>
                    <TableHead className="font-medium">Serviço</TableHead>
                    <TableHead className="font-medium">Local</TableHead>
                    <TableHead className="font-medium">Equipe</TableHead>
                    <TableHead
                      className="font-medium cursor-pointer select-none"
                      onClick={() => setSortDir(d => d === "asc" ? "desc" : "asc")}
                    >
                      <span className="flex items-center gap-1">
                        Data
                        <ArrowUpDown className="w-3.5 h-3.5 text-muted-foreground" />
                      </span>
                    </TableHead>
                    <TableHead className="font-medium">Status</TableHead>
                    <TableHead className="w-20"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredEvents.map((event) => {
                    const status = getEventStatus(event.data_evento);
                    return (
                      <TableRow
                        key={event.id}
                        className="border-border hover:bg-muted/40 transition-colors cursor-pointer"
                        onClick={() => openModal(event)}
                      >
                        <TableCell>
                          <p className="text-sm font-medium text-foreground">{event.titulo}</p>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm text-foreground">
                            {(event as any).clientes?.nome || "—"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm text-foreground">
                            {(event as any).services?.nome || "—"}
                          </span>
                        </TableCell>
                        <TableCell>
                          {(event as any).local ? (
                            <span className="text-sm text-muted-foreground flex items-center gap-1">
                              <MapPin className="w-3 h-3" />
                              {(event as any).local}
                            </span>
                          ) : (
                            <span className="text-sm text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {event.responsavel_proprio !== false ? (
                            <span className="text-xs text-muted-foreground">Eu mesmo</span>
                          ) : (allEventTeams[event.id]?.length ?? 0) > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {allEventTeams[event.id].map((t) => (
                                <span key={t.id} className="text-[11px] px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                                  {t.nome}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-sm text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div>
                            <p className="text-sm">{format(new Date(event.data_evento), "dd/MM/yyyy")}</p>
                            <p className="text-xs text-muted-foreground">{format(new Date(event.data_evento), "HH:mm")}</p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <StatusBadge tone={status.tone}>
                            {status.label}
                          </StatusBadge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={() => openModal(event)}
                              aria-label="Editar evento" title="Editar evento"
                              className="h-9 w-9 flex items-center justify-center rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => deleteEvent.mutate(event.id)}
                              aria-label="Mover para lixeira" title="Mover para lixeira"
                              className="h-9 w-9 flex items-center justify-center rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </div>
        </>
      ) : (
        <div className="space-y-6">
          {/* Calendar + Day detail */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <div className="bg-card border border-border rounded-xl p-6">
                <Calendar
                  mode="single"
                  selected={selectedDate}
                  onSelect={setSelectedDate}
                  locale={ptBR}
                  className="w-full"
                  modifiers={{ hasEvent: eventDates }}
                  modifiersClassNames={{ hasEvent: "bg-primary/20 text-primary font-semibold" }}
                />
              </div>
            </div>

            <div className="bg-card border border-border rounded-xl p-5">
              <h3 className="font-display font-semibold text-foreground mb-4">
                {selectedDate
                  ? format(selectedDate, "dd 'de' MMMM", { locale: ptBR })
                  : "Selecione uma data"}
              </h3>

              <div className="space-y-3">
                {eventsForDate.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    Nenhum evento nesta data
                  </p>
                ) : (
                  eventsForDate.map((event) => (
                    <div
                      key={event.id}
                      className="p-3 rounded-lg bg-muted/50 border border-border/50 group cursor-pointer hover:bg-muted/70 transition-colors"
                      onClick={() => openModal(event)}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm text-foreground">{event.titulo}</p>
                          <p className="text-xs text-muted-foreground mt-1">
                            {format(new Date(event.data_evento), "HH:mm")}
                          </p>
                          {(event as any).local && (
                            <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                              <MapPin className="w-3 h-3" />
                              {(event as any).local}
                            </p>
                          )}
                          {(event as any).clientes && (
                            <p className="text-xs text-primary mt-1">
                              Cliente: {((event as any).clientes as { nome: string }).nome}
                            </p>
                          )}
                          {(event as any).services && (
                            <p className="text-xs text-muted-foreground mt-0.5">
                              Serviço: {((event as any).services as { nome: string }).nome}
                            </p>
                          )}
                        </div>
                        <div className="flex gap-1 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => openModal(event)}
                            aria-label="Editar evento" title="Editar evento"
                            className="h-9 w-9 flex items-center justify-center rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => deleteEvent.mutate(event.id)}
                            aria-label="Mover para lixeira" title="Mover para lixeira"
                            className="h-9 w-9 flex items-center justify-center rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Full event list below */}
          <div className="flex items-center gap-2 flex-wrap">
            {filters.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={cn(
                  "px-3 py-1.5 rounded-md text-sm font-medium transition-colors",
                  filter === f.key
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                )}
              >
                {f.label}
              </button>
            ))}
            <SearchInput
              containerClassName="ml-auto w-64"
              placeholder="Buscar por evento, cliente, local, data..."
              value={searchQuery}
              onValueChange={setSearchQuery}
              className="h-8 bg-muted border-border text-sm"
            />
          </div>

          <div className="rounded-xl border border-border bg-card overflow-hidden">
            {eventsError ? (
              <ErrorState title="Não foi possível carregar os eventos" onRetry={() => refetchEvents()} />
            ) : filteredEvents.length === 0 ? (
              events.length === 0 ? (
                <EmptyState icon={CalendarIcon} title="Nenhum evento cadastrado" description="Crie o primeiro evento da sua agenda." action={<Button onClick={() => openModal()}><Plus className="w-4 h-4 mr-1" /> Novo Evento</Button>} />
              ) : (
                <EmptyState icon={CalendarIcon} title="Nenhum evento encontrado" description="Ajuste os filtros ou a busca." />
              )
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="border-border bg-muted/30">
                    <TableHead className="font-medium">Evento</TableHead>
                    <TableHead className="font-medium">Cliente</TableHead>
                    <TableHead className="font-medium">Serviço</TableHead>
                    <TableHead className="font-medium">Local</TableHead>
                    <TableHead
                      className="font-medium cursor-pointer select-none"
                      onClick={() => setSortDir(d => d === "asc" ? "desc" : "asc")}
                    >
                      <span className="flex items-center gap-1">
                        Data
                        <ArrowUpDown className="w-3.5 h-3.5 text-muted-foreground" />
                      </span>
                    </TableHead>
                    <TableHead className="font-medium">Status</TableHead>
                    <TableHead className="w-20"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredEvents.map((event) => {
                    const status = getEventStatus(event.data_evento);
                    return (
                      <TableRow
                        key={event.id}
                        className="border-border hover:bg-muted/40 transition-colors cursor-pointer"
                        onClick={() => openModal(event)}
                      >
                        <TableCell>
                          <p className="text-sm font-medium text-foreground">{event.titulo}</p>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm text-foreground">
                            {(event as any).clientes?.nome || "—"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm text-foreground">
                            {(event as any).services?.nome || "—"}
                          </span>
                        </TableCell>
                        <TableCell>
                          {(event as any).local ? (
                            <span className="text-sm text-muted-foreground flex items-center gap-1">
                              <MapPin className="w-3 h-3" />
                              {(event as any).local}
                            </span>
                          ) : (
                            <span className="text-sm text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div>
                            <p className="text-sm">{format(new Date(event.data_evento), "dd/MM/yyyy")}</p>
                            <p className="text-xs text-muted-foreground">{format(new Date(event.data_evento), "HH:mm")}</p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <StatusBadge tone={status.tone}>
                            {status.label}
                          </StatusBadge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={() => openModal(event)}
                              aria-label="Editar evento" title="Editar evento"
                              className="h-9 w-9 flex items-center justify-center rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => deleteEvent.mutate(event.id)}
                              aria-label="Mover para lixeira" title="Mover para lixeira"
                              className="h-9 w-9 flex items-center justify-center rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </div>
        </div>
      )}

      {/* Event Modal (Create/Edit) */}
      <Dialog open={isModalOpen} onOpenChange={(v) => { if (!v) resetForm(); setIsModalOpen(v); }}>
        <DialogContent className="bg-card border-border sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingEvent ? "Editar Evento" : "Novo Evento"}</DialogTitle>
          </DialogHeader>

          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); handleSaveEvent(); }}>
            <div className="space-y-2">
              <Label>Título *</Label>
              <Input
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ex: Formatura Medicina 2026"
                className="bg-muted border-border"
              />
            </div>

            <ClienteSearchSelect
              clientes={clientes}
              value={selectedClienteId}
              onChange={setSelectedClienteId}
            />

            <div className="space-y-2">
              <Label>Serviço</Label>
              <ServiceInlineSelect
                services={services}
                selectedId={selectedServiceId}
                onSelect={handleServiceChange}
                onNewService={() => setServiceModalOpen(true)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Data *</Label>
                <DatePickerField
                  value={modalDate ? format(modalDate, "yyyy-MM-dd") : ""}
                  onChange={(v) => setModalDate(v ? parseLocalDate(v) : undefined)}
                  placeholder="Selecione"
                />
              </div>
              <div className="space-y-2">
                <Label>Início</Label>
                <TimePickerField value={hora} onChange={setHora} />
              </div>
              <div className="space-y-2">
                <Label>Término</Label>
                <TimePickerField value={horaFim} onChange={setHoraFim} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Local</Label>
              <Input
                value={local}
                onChange={(e) => setLocal(e.target.value)}
                placeholder="Ex: Igreja São José, Buffet..."
                className="bg-muted border-border"
              />
            </div>

            {/* Equipe */}
            <div className="space-y-3 rounded-lg border border-border p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <HardHat className="w-4 h-4 text-muted-foreground" />
                  <Label className="m-0">Eu mesmo vou neste evento</Label>
                </div>
                <Switch checked={responsavelProprio} onCheckedChange={setResponsavelProprio} />
              </div>
              <div className="space-y-2 pt-2 border-t border-border">
                <Label className="text-xs text-muted-foreground">Equipe escalada (além de você, se marcado acima)</Label>
                  {teamMembers.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Nenhum profissional cadastrado.</p>
                  ) : (
                    <div className="space-y-1 max-h-40 overflow-y-auto">
                      {teamMembers.map((m) => {
                        const checked = selectedTeamIds.includes(m.id);
                        return (
                          <label key={m.id} className="flex items-center gap-2 px-2 py-2 min-h-10 rounded hover:bg-muted cursor-pointer text-sm">
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(v) => {
                                setSelectedTeamIds(prev => v === true ? [...prev, m.id] : prev.filter(id => id !== m.id));
                              }}
                            />
                            <span className="text-foreground">{m.nome}</span>
                            {m.funcao && <span className="text-xs text-muted-foreground">· {m.funcao}</span>}
                          </label>
                        );
                      })}
                    </div>
                  )}
                  <Button type="button" variant="outline" size="sm" onClick={() => setTeamModalOpen(true)} className="w-full gap-2">
                    <UserPlus className="w-3.5 h-3.5" />
                    Cadastrar novo profissional
                  </Button>
              </div>
            </div>

            <FormActions
              onCancel={() => { resetForm(); setIsModalOpen(false); }}
              loading={createEvent.isPending || updateEvent.isPending}
              submitLabel={editingEvent ? "Salvar" : "Criar evento"}
              loadingLabel={editingEvent ? "Salvando..." : "Criando..."}
            />
          </form>
        </DialogContent>
      </Dialog>

      <TeamMemberModal open={teamModalOpen} onOpenChange={setTeamModalOpen} onCreated={(id) => setSelectedTeamIds(prev => [...prev, id])} />
      <ServiceModal open={serviceModalOpen} onOpenChange={setServiceModalOpen} />
    </>
  );
};

export default AgendaPage;
