import { useEffect, useState } from "react";
import { Briefcase } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { BUSINESS_SEGMENTS, showsEntregas } from "@/lib/businessSegments";
import { useBusinessSegment, useUpdateBusinessSegment } from "@/hooks/useBusinessSegment";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** No primeiro acesso a pessoa precisa escolher: não dá para fechar sem salvar. */
  required?: boolean;
}

const BusinessSegmentDialog = ({ open, onOpenChange, required = false }: Props) => {
  const { segmento, usaEntregas } = useBusinessSegment();
  const update = useUpdateBusinessSegment();
  const [choice, setChoice] = useState<string | null>(segmento);
  const [entregas, setEntregas] = useState<boolean>(showsEntregas(segmento, usaEntregas));
  const [entregasTouched, setEntregasTouched] = useState(usaEntregas !== null);

  useEffect(() => {
    if (!open) return;
    setChoice(segmento);
    setEntregas(showsEntregas(segmento, usaEntregas));
    setEntregasTouched(usaEntregas !== null);
  }, [open, segmento, usaEntregas]);

  const pick = (value: string) => {
    setChoice(value);
    if (!entregasTouched) setEntregas(showsEntregas(value, null));
  };

  const save = async () => {
    if (!choice) return;
    try {
      await update.mutateAsync({ segmento: choice, usa_entregas: entregas });
      toast.success("Segmento salvo.");
      onOpenChange(false);
    } catch {
      toast.error("Não foi possível salvar o segmento.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && required) return; onOpenChange(next); }}>
      <DialogContent
        className={cn("sm:max-w-lg", required && "[&>button.absolute]:hidden")}
        onEscapeKeyDown={(e) => { if (required) e.preventDefault(); }}
        onPointerDownOutside={(e) => { if (required) e.preventDefault(); }}
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <Briefcase className="h-6 w-6" />
        </div>
        <DialogHeader className="text-left">
          <DialogTitle className="text-xl">Qual é o seu tipo de negócio?</DialogTitle>
          <DialogDescription className="leading-relaxed">
            Assim o CRM mostra os módulos e os exemplos certos para você. Dá para mudar depois em Catálogo.
          </DialogDescription>
        </DialogHeader>
        <div role="radiogroup" aria-label="Segmento do negócio" className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {BUSINESS_SEGMENTS.map((s) => (
            <button
              key={s.value}
              type="button"
              role="radio"
              aria-checked={choice === s.value}
              onClick={() => pick(s.value)}
              className={cn(
                "min-h-11 px-3 rounded-lg border text-sm text-left transition-colors",
                choice === s.value ? "border-primary bg-primary/10 text-primary font-medium" : "border-border text-foreground hover:border-foreground/30",
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-3">
          <div>
            <Label htmlFor="usa-entregas" className="text-sm font-medium">Usar o módulo Entregas</Label>
            <p className="text-xs text-muted-foreground mt-1">Funil de pós-evento com galerias de fotos para o cliente.</p>
          </div>
          <Switch
            id="usa-entregas"
            checked={entregas}
            onCheckedChange={(v) => { setEntregas(v); setEntregasTouched(true); }}
          />
        </div>
        <Button className="w-full" onClick={save} disabled={!choice || update.isPending}>
          {update.isPending ? "Salvando..." : "Salvar"}
        </Button>
      </DialogContent>
    </Dialog>
  );
};

export default BusinessSegmentDialog;
