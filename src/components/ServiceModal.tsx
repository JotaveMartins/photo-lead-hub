import { useState, useEffect } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FormActions } from "@/components/ui/form-actions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import ProductPhotosField from "@/components/ProductPhotosField";
import { useCreateService, useUpdateService, type Service } from "@/hooks/useServices";
import { BILLING_UNITS } from "@/lib/businessSegments";
import { uploadProductPhotos, type ProductPhoto } from "@/lib/productPhotos";

interface ServiceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  service?: Service | null;
  onCreated?: (service: Service) => void;
}

type PrecoRow = { horas: string; valor: string };

/** A IA lê até este tamanho (formatCatalogItem em _shared/ai-prompt.ts). */
const MAX_DESCRICAO = 600;

const ServiceModal = ({ open, onOpenChange, service, onCreated }: ServiceModalProps) => {
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [fotos, setFotos] = useState<ProductPhoto[]>([]);
  const [valorBase, setValorBase] = useState("");
  const [custoInterno, setCustoInterno] = useState("");
  const [unidade, setUnidade] = useState("evento");
  const [duracao, setDuracao] = useState("");
  const [precos, setPrecos] = useState<PrecoRow[]>([]);
  const [saving, setSaving] = useState(false);

  const createService = useCreateService();
  const updateService = useUpdateService();

  useEffect(() => {
    setNome(service?.nome ?? "");
    setDescricao(service?.descricao ?? "");
    setFotos((service?.fotos ?? []).map((url) => ({ url })));
    setValorBase(service?.valor_base.toString() ?? "");
    setCustoInterno(service?.custo_interno?.toString() ?? "");
    setUnidade(service?.unidade_cobranca || "evento");
    setDuracao(service?.duracao_horas?.toString() ?? "");
    setPrecos((service?.precos ?? []).map((p) => ({ horas: String(p.horas), valor: String(p.valor) })));
  }, [service, open]);

  const updatePreco = (index: number, change: Partial<PrecoRow>) =>
    setPrecos((rows) => rows.map((row, i) => (i === index ? { ...row, ...change } : row)));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (saving) return;
    setSaving(true);
    try {
      let urls: string[];
      try {
        urls = await uploadProductPhotos(fotos);
      } catch {
        toast.error("Não foi possível enviar as fotos. Tente outra imagem ou tente novamente.");
        return;
      }
      const data = {
        nome: nome.trim(),
        categoria: service?.categoria ?? "",
        descricao: descricao.trim() || null,
        fotos: urls,
        valor_base: parseFloat(valorBase) || 0,
        custo_interno: custoInterno ? parseFloat(custoInterno) : null,
        unidade_cobranca: unidade,
        duracao_horas: duracao ? parseFloat(duracao) : null,
        precos: precos.map((p) => ({ horas: parseFloat(p.horas), valor: parseFloat(p.valor) })),
        ativo: service?.ativo ?? true,
      };

      if (service) {
        await updateService.mutateAsync({ id: service.id, ...data });
      } else {
        const created = await createService.mutateAsync(data);
        if (created && onCreated) onCreated(created as unknown as Service);
      }
      onOpenChange(false);
    } catch {
      // O hook já avisou. O formulário continua aberto para tentar de novo.
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!saving) onOpenChange(next); }}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto bg-card border-border">
        <DialogHeader>
          <DialogTitle className="text-xl font-display">
            {service ? "Editar produto ou serviço" : "Novo produto ou serviço"}
          </DialogTitle>
          <DialogDescription>Estas informações são usadas nas vendas e pela IA de atendimento.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <ProductPhotosField photos={fotos} onChange={setFotos} disabled={saving} />

          <div className="space-y-2">
            <Label htmlFor="service-nome">Nome *</Label>
            <Input
              id="service-nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: Cabine fotográfica, Espelho, Decoração"
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="service-descricao">Informações <span className="text-xs text-muted-foreground">opcional</span></Label>
            <Textarea
              id="service-descricao"
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              maxLength={MAX_DESCRICAO}
              rows={4}
              placeholder="Como funciona, o que está incluído, medidas e o que o cliente precisa oferecer no local."
            />
            <p className="text-xs text-muted-foreground">{descricao.length} de {MAX_DESCRICAO} caracteres</p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="service-valor">Valor (R$) *</Label>
              <Input
                id="service-valor"
                type="number"
                step="0.01"
                min="0"
                value={valorBase}
                onChange={(e) => setValorBase(e.target.value)}
                placeholder="0,00"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="service-unidade">Cobrança</Label>
              <Select value={unidade} onValueChange={setUnidade}>
                <SelectTrigger id="service-unidade">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BILLING_UNITS.map((u) => (
                    <SelectItem key={u.value} value={u.value}>{u.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="service-duracao">Horas <span className="text-xs text-muted-foreground">opcional</span></Label>
              <Input
                id="service-duracao"
                type="number"
                step="0.5"
                min="0.5"
                max="240"
                value={duracao}
                onChange={(e) => setDuracao(e.target.value)}
                placeholder="Ex.: 3"
              />
            </div>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium leading-none">
              Outras durações <span className="text-xs font-normal text-muted-foreground">opcional</span>
            </legend>
            <p className="text-xs text-muted-foreground">Valor total quando o cliente contrata mais ou menos horas.</p>
            {precos.map((row, i) => (
              <div key={i} className="flex items-end gap-3">
                <div className="flex-1 space-y-2">
                  <Label htmlFor={`service-preco-horas-${i}`}>Duração em horas *</Label>
                  <Input
                    id={`service-preco-horas-${i}`}
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="240"
                    value={row.horas}
                    onChange={(e) => updatePreco(i, { horas: e.target.value })}
                    placeholder="Ex.: 4"
                    required
                  />
                </div>
                <div className="flex-1 space-y-2">
                  <Label htmlFor={`service-preco-valor-${i}`}>Valor total (R$) *</Label>
                  <Input
                    id={`service-preco-valor-${i}`}
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={row.valor}
                    onChange={(e) => updatePreco(i, { valor: e.target.value })}
                    placeholder="0,00"
                    required
                  />
                </div>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-10 w-10 text-muted-foreground hover:text-destructive"
                      aria-label={`Remover duração ${i + 1}`}
                      onClick={() => setPrecos((rows) => rows.filter((_, j) => j !== i))}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Remover duração</TooltipContent>
                </Tooltip>
              </div>
            ))}
            <Button type="button" variant="outline" onClick={() => setPrecos((rows) => [...rows, { horas: "", valor: "" }])}>
              <Plus className="h-4 w-4" /> Adicionar duração
            </Button>
          </fieldset>

          <div className="space-y-2">
            <Label htmlFor="service-custo">Custo de execução (R$) <span className="text-xs text-muted-foreground">opcional</span></Label>
            <Input
              id="service-custo"
              type="number"
              step="0.01"
              min="0"
              value={custoInterno}
              onChange={(e) => setCustoInterno(e.target.value)}
              placeholder="0,00"
            />
            <p className="text-xs text-muted-foreground">Só para calcular a margem. A IA não vê este valor.</p>
          </div>

          <FormActions onCancel={() => onOpenChange(false)} loading={saving} submitLabel={service ? "Salvar" : "Criar"} />
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default ServiceModal;
