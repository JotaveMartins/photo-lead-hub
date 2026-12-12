import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSaveEquipamento, type EquipamentoRow } from "@/hooks/useEquipamentos";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  equipamento?: EquipamentoRow | null;
  categorias: string[];
}

const EquipamentoDialog = ({ open, onOpenChange, equipamento, categorias }: Props) => {
  const save = useSaveEquipamento();
  const [nome, setNome] = useState("");
  const [categoria, setCategoria] = useState("");
  const [quantidade, setQuantidade] = useState("1");
  const [montagem, setMontagem] = useState("0");
  const [desmontagem, setDesmontagem] = useState("0");
  const [observacoes, setObservacoes] = useState("");

  useEffect(() => {
    if (!open) return;
    setNome(equipamento?.nome ?? "");
    setCategoria(equipamento?.categoria ?? "");
    setQuantidade(String(equipamento?.quantidade ?? 1));
    setMontagem(String((equipamento?.montagem_min ?? 0) / 60));
    setDesmontagem(String((equipamento?.desmontagem_min ?? 0) / 60));
    setObservacoes(equipamento?.observacoes ?? "");
  }, [open, equipamento]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const toMin = (h: string) => Math.max(0, Math.round((parseFloat(h.replace(",", ".")) || 0) * 60));
    await save.mutateAsync({
      id: equipamento?.id,
      nome: nome.trim(),
      categoria: categoria.trim() || null,
      quantidade: Math.max(1, parseInt(quantidade) || 1),
      montagem_min: toMin(montagem),
      desmontagem_min: toMin(desmontagem),
      observacoes: observacoes.trim() || null,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-card border-border">
        <DialogHeader>
          <DialogTitle className="font-display">{equipamento ? "Editar equipamento" : "Novo equipamento"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="eq-nome">Nome *</Label>
            <Input id="eq-nome" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex: Cabine 360" className="bg-muted border-border" required maxLength={120} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="eq-categoria">Categoria</Label>
              <Input id="eq-categoria" list="eq-categorias" value={categoria} onChange={(e) => setCategoria(e.target.value)} placeholder="Ex: Cabines" className="bg-muted border-border" maxLength={80} />
              <datalist id="eq-categorias">
                {categorias.map((c) => <option key={c} value={c} />)}
              </datalist>
            </div>
            <div className="space-y-2">
              <Label htmlFor="eq-qtd">Quantidade *</Label>
              <Input id="eq-qtd" type="number" min={1} value={quantidade} onChange={(e) => setQuantidade(e.target.value)} className="bg-muted border-border" required />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="eq-montagem">Montagem antes (horas)</Label>
              <Input id="eq-montagem" type="number" min={0} step={0.5} value={montagem} onChange={(e) => setMontagem(e.target.value)} className="bg-muted border-border" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="eq-desmontagem">Desmontagem depois (horas)</Label>
              <Input id="eq-desmontagem" type="number" min={0} step={0.5} value={desmontagem} onChange={(e) => setDesmontagem(e.target.value)} className="bg-muted border-border" />
            </div>
          </div>
          <p className="text-xs text-muted-foreground -mt-2">Esse tempo entra na conta de disponibilidade: o item fica ocupado antes e depois do evento.</p>
          <div className="space-y-2">
            <Label htmlFor="eq-obs">Observações</Label>
            <Textarea id="eq-obs" value={observacoes} onChange={(e) => setObservacoes(e.target.value)} className="bg-muted border-border" maxLength={2000} rows={3} />
          </div>
          <div className="flex gap-3 justify-end pt-4 border-t border-border">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={!nome.trim() || save.isPending}>{save.isPending ? "Salvando..." : "Salvar"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default EquipamentoDialog;
