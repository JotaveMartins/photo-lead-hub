import { useEffect, useMemo, useState } from "react";
import { addDays, format, startOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useEvents } from "@/hooks/useEvents";
import { useAlocacoes, useCreateAlocacao, type EquipamentoRow } from "@/hooks/useEquipamentos";
import { availability, eventWindow, type Alocacao } from "@/lib/equipmentAvailability";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  equipamentos: EquipamentoRow[];
  /** "evento" aloca num evento da agenda; "manutencao" bloqueia o item por um período. */
  mode: "evento" | "manutencao";
  initialEquipamentoId?: string;
}

const AlocacaoDialog = ({ open, onOpenChange, equipamentos, mode, initialEquipamentoId }: Props) => {
  const { data: events = [] } = useEvents();
  const create = useCreateAlocacao();
  const [equipamentoId, setEquipamentoId] = useState("");
  const [eventId, setEventId] = useState("");
  const [quantidade, setQuantidade] = useState("1");
  const [situacao, setSituacao] = useState<"reservado" | "pre_reserva">("reservado");
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");

  useEffect(() => {
    if (!open) return;
    setEquipamentoId(initialEquipamentoId ?? equipamentos[0]?.id ?? "");
    setEventId("");
    setQuantidade("1");
    setSituacao("reservado");
    const today = format(new Date(), "yyyy-MM-dd");
    setInicio(today);
    setFim(today);
  }, [open, initialEquipamentoId, equipamentos]);

  const upcoming = useMemo(() => {
    const limit = startOfDay(addDays(new Date(), -1)).getTime();
    return events.filter((e) => new Date(e.data_evento).getTime() >= limit);
  }, [events]);

  const periodo = useMemo(() => {
    if (mode === "manutencao") {
      if (!inicio || !fim) return null;
      const start = new Date(`${inicio}T00:00:00`);
      const end = addDays(new Date(`${fim}T00:00:00`), 1);
      return end > start ? { start, end } : null;
    }
    const ev = events.find((e) => e.id === eventId);
    return ev ? eventWindow(ev) : null;
  }, [mode, inicio, fim, eventId, events]);

  const { data: allocations = [] } = useAlocacoes(periodo?.start ?? new Date(), periodo?.end ?? new Date());
  const equipamento = equipamentos.find((e) => e.id === equipamentoId);
  const qtd = Math.max(1, parseInt(quantidade) || 1);
  const disp = equipamento && periodo ? availability(equipamento, allocations as Alocacao[], periodo.start, periodo.end) : null;
  const conflict = !!disp && qtd > disp.disponivel;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!equipamento || !periodo) return;
    await create.mutateAsync({
      equipamento_id: equipamento.id,
      event_id: mode === "evento" ? eventId : null,
      quantidade: qtd,
      inicio: periodo.start.toISOString(),
      fim: periodo.end.toISOString(),
      situacao: mode === "manutencao" ? "manutencao" : situacao,
      observacoes: null,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-card border-border">
        <DialogHeader>
          <DialogTitle className="font-display">{mode === "evento" ? "Alocar em evento" : "Registrar manutenção"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="al-equip">Equipamento *</Label>
            <Select value={equipamentoId} onValueChange={setEquipamentoId}>
              <SelectTrigger id="al-equip" className="bg-muted border-border"><SelectValue placeholder="Escolha" /></SelectTrigger>
              <SelectContent>
                {equipamentos.map((e) => <SelectItem key={e.id} value={e.id}>{e.nome} ({e.quantidade})</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {mode === "evento" ? (
            <div className="space-y-2">
              <Label htmlFor="al-evento">Evento da agenda *</Label>
              <Select value={eventId} onValueChange={setEventId}>
                <SelectTrigger id="al-evento" className="bg-muted border-border"><SelectValue placeholder={upcoming.length ? "Escolha o evento" : "Nenhum evento futuro na agenda"} /></SelectTrigger>
                <SelectContent>
                  {upcoming.map((ev) => (
                    <SelectItem key={ev.id} value={ev.id}>
                      {format(new Date(ev.data_evento), "dd/MM HH:mm", { locale: ptBR })} · {ev.titulo}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="al-inicio">De *</Label>
                <Input id="al-inicio" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} className="bg-muted border-border" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="al-fim">Até *</Label>
                <Input id="al-fim" type="date" value={fim} min={inicio} onChange={(e) => setFim(e.target.value)} className="bg-muted border-border" required />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="al-qtd">Quantidade *</Label>
              <Input id="al-qtd" type="number" min={1} value={quantidade} onChange={(e) => setQuantidade(e.target.value)} className="bg-muted border-border" required />
            </div>
            {mode === "evento" && (
              <div className="space-y-2">
                <Label htmlFor="al-situacao">Situação</Label>
                <Select value={situacao} onValueChange={(v) => setSituacao(v as "reservado" | "pre_reserva")}>
                  <SelectTrigger id="al-situacao" className="bg-muted border-border"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="reservado">Reservado</SelectItem>
                    <SelectItem value="pre_reserva">Pré-reserva</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {disp && equipamento && (
            <div className={`rounded-lg border p-3 text-sm ${conflict ? "border-destructive/60 bg-destructive/10" : "border-border bg-muted/40"}`} role="status">
              {conflict ? (
                <p className="flex items-start gap-2 text-destructive">
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                  Só {disp.disponivel} de {equipamento.quantidade} livre(s) nesse horário. Dá para salvar, mas vai aparecer como conflito.
                </p>
              ) : (
                <p className="text-muted-foreground">{disp.disponivel} de {equipamento.quantidade} livre(s) nesse horário, contando montagem e desmontagem.</p>
              )}
            </div>
          )}

          <div className="flex gap-3 justify-end pt-4 border-t border-border">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" variant={conflict ? "destructive" : "default"} disabled={!equipamento || !periodo || create.isPending}>
              {conflict ? "Salvar com conflito" : "Salvar"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default AlocacaoDialog;
