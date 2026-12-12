import { useMemo, useState } from "react";
import { addDays, format, isToday, startOfWeek } from "date-fns";
import { ptBR } from "date-fns/locale";
import { AlertTriangle, CalendarPlus, ChevronLeft, ChevronRight, Pencil, Plus, Trash2, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import EquipamentoDialog from "@/components/equipamentos/EquipamentoDialog";
import AlocacaoDialog from "@/components/equipamentos/AlocacaoDialog";
import { useAlocacoes, useDeleteAlocacao, useDeleteEquipamento, useEquipamentos, type EquipamentoRow } from "@/hooks/useEquipamentos";
import { dayCells, SITUACAO_LABEL, type Alocacao, type CellState, type Situacao } from "@/lib/equipmentAvailability";
import { cn } from "@/lib/utils";

const CELL_STYLE: Record<Exclude<CellState, "livre">, string> = {
  reservado: "bg-sky-500/20 text-sky-200 border-sky-500/40",
  pre_reserva: "bg-muted text-muted-foreground border-border border-dashed",
  manutencao: "bg-amber-500/20 text-amber-200 border-amber-500/40",
  conflito: "bg-destructive/20 text-destructive border-destructive/50",
};

const LEGEND: { state: Exclude<CellState, "livre">; label: string }[] = [
  { state: "reservado", label: "Reservado" },
  { state: "pre_reserva", label: "Pré-reserva" },
  { state: "manutencao", label: "Manutenção" },
  { state: "conflito", label: "Conflito" },
];

type AlocacaoComEvento = Alocacao & { events?: { titulo: string } | null };

const EquipamentosPage = () => {
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const { data: equipamentos = [], isLoading } = useEquipamentos();
  const { data: allocations = [] } = useAlocacoes(weekStart, addDays(weekStart, 7));
  const deleteAlocacao = useDeleteAlocacao();
  const deleteEquipamento = useDeleteEquipamento();

  const [equipDialog, setEquipDialog] = useState<{ open: boolean; item: EquipamentoRow | null }>({ open: false, item: null });
  const [alocDialog, setAlocDialog] = useState<{ open: boolean; mode: "evento" | "manutencao"; equipamentoId?: string }>({ open: false, mode: "evento" });
  const [toDelete, setToDelete] = useState<EquipamentoRow | null>(null);

  const categorias = useMemo(() => [...new Set(equipamentos.map((e) => e.categoria).filter(Boolean) as string[])].sort(), [equipamentos]);
  const rows = useMemo(
    () => equipamentos.map((e) => ({ equipamento: e, cells: dayCells(e, allocations as AlocacaoComEvento[], days) })),
    [equipamentos, allocations, days],
  );
  const conflitos = rows.reduce((n, r) => n + r.cells.filter((c) => c.state === "conflito").length, 0);
  const emEvento = new Set((allocations as AlocacaoComEvento[]).filter((a) => a.situacao !== "manutencao").map((a) => a.equipamento_id)).size;
  const emManutencao = new Set((allocations as AlocacaoComEvento[]).filter((a) => a.situacao === "manutencao").map((a) => a.equipamento_id)).size;
  const totalItens = equipamentos.reduce((n, e) => n + e.quantidade, 0);

  const stats = [
    { label: "Itens cadastrados", value: totalItens, hint: `${equipamentos.length} equipamento(s)` },
    { label: "Em evento nesta semana", value: emEvento, hint: "equipamentos com reserva" },
    { label: "Em manutenção", value: emManutencao, hint: "nesta semana" },
    { label: "Conflitos", value: conflitos, hint: conflitos ? "dias com mais uso que estoque" : "nenhum nesta semana", alert: conflitos > 0 },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Equipamentos"
        description="Controle o que você tem e onde cada item vai estar em cada evento."
        secondaryActions={
          <>
            <Button variant="outline" className="gap-2" disabled={!equipamentos.length} onClick={() => setAlocDialog({ open: true, mode: "manutencao" })}>
              <Wrench className="w-4 h-4" /> Registrar manutenção
            </Button>
            <Button variant="outline" className="gap-2" disabled={!equipamentos.length} onClick={() => setAlocDialog({ open: true, mode: "evento" })}>
              <CalendarPlus className="w-4 h-4" /> Alocar em evento
            </Button>
          </>
        }
        action={
          <Button className="gap-2" onClick={() => setEquipDialog({ open: true, item: null })}>
            <Plus className="w-4 h-4" /> Novo equipamento
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {stats.map((s) => (
          <div key={s.label} className={cn("rounded-xl border bg-card p-4", s.alert ? "border-destructive/60" : "border-border")}>
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className={cn("mt-1 text-2xl font-display font-bold", s.alert ? "text-destructive" : "text-foreground")}>{s.value}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{s.hint}</p>
          </div>
        ))}
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : equipamentos.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title="Nenhum equipamento cadastrado"
          description="Cadastre cabines, totens, impressoras e o que mais você leva para os eventos."
          action={<Button onClick={() => setEquipDialog({ open: true, item: null })}><Plus className="w-4 h-4 mr-2" />Novo equipamento</Button>}
        />
      ) : (
        <Tabs defaultValue="disponibilidade">
          <TabsList>
            <TabsTrigger value="disponibilidade">Disponibilidade</TabsTrigger>
            <TabsTrigger value="inventario">Inventário</TabsTrigger>
          </TabsList>

          <TabsContent value="disponibilidade" className="mt-4">
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-border">
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="icon" className="h-9 w-9" aria-label="Semana anterior" onClick={() => setWeekStart((d) => addDays(d, -7))}><ChevronLeft className="w-4 h-4" /></Button>
                  <span className="text-sm font-medium text-foreground">
                    {format(days[0], "d 'de' MMM", { locale: ptBR })} a {format(days[6], "d 'de' MMM", { locale: ptBR })}
                  </span>
                  <Button variant="outline" size="icon" className="h-9 w-9" aria-label="Próxima semana" onClick={() => setWeekStart((d) => addDays(d, 7))}><ChevronRight className="w-4 h-4" /></Button>
                  <Button variant="ghost" size="sm" onClick={() => setWeekStart(startOfWeek(new Date(), { weekStartsOn: 1 }))}>Hoje</Button>
                </div>
                <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                  {LEGEND.map((l) => (
                    <span key={l.state} className="inline-flex items-center gap-1.5">
                      <span className={cn("w-3 h-3 rounded border", CELL_STYLE[l.state])} />{l.label}
                    </span>
                  ))}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground">
                      <th className="text-left font-medium px-4 py-2 w-56">Equipamento</th>
                      {days.map((d) => (
                        <th key={d.toISOString()} className={cn("font-medium px-1 py-2 text-center", isToday(d) && "text-primary")}>
                          {format(d, "EEE d", { locale: ptBR })}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(({ equipamento, cells }) => (
                      <tr key={equipamento.id} className="border-b border-border/60">
                        <td className="px-4 py-2">
                          <p className="font-medium text-foreground">{equipamento.nome}</p>
                          <p className="text-xs text-muted-foreground">{equipamento.categoria ? `${equipamento.categoria} · ` : ""}{equipamento.quantidade} unidade(s)</p>
                        </td>
                        {cells.map((c) => (
                          <td key={c.day.toISOString()} className="px-1 py-1.5 align-middle">
                            {c.state === "livre" ? (
                              <button
                                type="button"
                                className="w-full min-h-10 rounded-md text-xs text-muted-foreground/0 hover:text-muted-foreground hover:bg-muted/40 focus-visible:text-muted-foreground"
                                aria-label={`Alocar ${equipamento.nome}`}
                                onClick={() => setAlocDialog({ open: true, mode: "evento", equipamentoId: equipamento.id })}
                              >
                                + Alocar
                              </button>
                            ) : (
                              <Popover>
                                <PopoverTrigger asChild>
                                  <button type="button" className={cn("w-full min-h-10 rounded-md border px-2 py-1 text-left text-[11px] font-medium leading-tight", CELL_STYLE[c.state])}>
                                    {c.state === "conflito" && <AlertTriangle className="inline w-3 h-3 mr-1" />}
                                    {c.allocations.length === 1
                                      ? (c.allocations[0] as AlocacaoComEvento).events?.titulo ?? SITUACAO_LABEL[c.allocations[0].situacao as Situacao]
                                      : `${c.emUso} de ${equipamento.quantidade} em uso`}
                                  </button>
                                </PopoverTrigger>
                                <PopoverContent className="w-72 space-y-2">
                                  <p className="text-sm font-medium">{equipamento.nome} · {format(c.day, "EEEE, d 'de' MMMM", { locale: ptBR })}</p>
                                  <ul className="space-y-1">
                                    {c.allocations.map((a) => (
                                      <li key={a.id} className="flex items-center gap-2 text-sm">
                                        <div className="flex-1 min-w-0">
                                          <p className="truncate">{(a as AlocacaoComEvento).events?.titulo ?? "Manutenção"}</p>
                                          <p className="text-xs text-muted-foreground">
                                            {a.quantidade} un. · {SITUACAO_LABEL[a.situacao as Situacao]} · {format(new Date(a.inicio), "dd/MM HH:mm")} a {format(new Date(a.fim), "dd/MM HH:mm")}
                                          </p>
                                        </div>
                                        <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label="Remover alocação" onClick={() => deleteAlocacao.mutate(a.id)}>
                                          <Trash2 className="w-4 h-4" />
                                        </Button>
                                      </li>
                                    ))}
                                  </ul>
                                </PopoverContent>
                              </Popover>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="inventario" className="mt-4">
            <div className="rounded-xl border border-border bg-card overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                    <th className="text-left font-medium px-4 py-3">Equipamento</th>
                    <th className="text-left font-medium px-4 py-3">Categoria</th>
                    <th className="text-left font-medium px-4 py-3">Quantidade</th>
                    <th className="text-left font-medium px-4 py-3">Montagem / desmontagem</th>
                    <th className="w-24" />
                  </tr>
                </thead>
                <tbody>
                  {equipamentos.map((e) => (
                    <tr key={e.id} className="border-b border-border/60">
                      <td className="px-4 py-3">
                        <p className="font-medium text-foreground">{e.nome}</p>
                        {e.observacoes && <p className="text-xs text-muted-foreground line-clamp-1">{e.observacoes}</p>}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{e.categoria ?? "Sem categoria"}</td>
                      <td className="px-4 py-3">{e.quantidade}</td>
                      <td className="px-4 py-3 text-muted-foreground">{e.montagem_min / 60}h antes · {e.desmontagem_min / 60}h depois</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" className="h-9 w-9" aria-label={`Editar ${e.nome}`} onClick={() => setEquipDialog({ open: true, item: e })}><Pencil className="w-4 h-4" /></Button>
                          <Button variant="ghost" size="icon" className="h-9 w-9" aria-label={`Excluir ${e.nome}`} onClick={() => setToDelete(e)}><Trash2 className="w-4 h-4" /></Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </TabsContent>
        </Tabs>
      )}

      <EquipamentoDialog open={equipDialog.open} onOpenChange={(open) => setEquipDialog((s) => ({ ...s, open }))} equipamento={equipDialog.item} categorias={categorias} />
      <AlocacaoDialog
        open={alocDialog.open}
        onOpenChange={(open) => setAlocDialog((s) => ({ ...s, open }))}
        equipamentos={equipamentos}
        mode={alocDialog.mode}
        initialEquipamentoId={alocDialog.equipamentoId}
      />
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Excluir equipamento?"
        description={toDelete ? `${toDelete.nome} sai do inventário e da disponibilidade.` : ""}
        confirmLabel="Excluir"
        onConfirm={() => { if (toDelete) deleteEquipamento.mutate(toDelete.id); setToDelete(null); }}
      />
    </div>
  );
};

export default EquipamentosPage;
