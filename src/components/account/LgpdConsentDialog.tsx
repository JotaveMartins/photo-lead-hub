import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { CONSENT_MARKETING_LABEL, CONSENT_TERMS_LABEL, TERMS_SECTIONS } from "@/lib/lgpdTerms";
import { useSaveLgpdConsent } from "@/hooks/useLgpdConsent";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Sem aceite da versão atual não dá para fechar. */
  required?: boolean;
  initialMarketing?: boolean;
}

export const TermsBody = () => (
  <div className="space-y-4 text-sm leading-relaxed text-muted-foreground">
    {TERMS_SECTIONS.map((s) => (
      <section key={s.title} className="space-y-1.5">
        <h3 className="font-semibold text-foreground">{s.title}</h3>
        {s.paragraphs.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </section>
    ))}
  </div>
);

const LgpdConsentDialog = ({ open, onOpenChange, required = false, initialMarketing = false }: Props) => {
  const save = useSaveLgpdConsent();
  const [terms, setTerms] = useState(false);
  const [marketing, setMarketing] = useState(initialMarketing);

  useEffect(() => {
    if (!open) return;
    setTerms(!required);
    setMarketing(initialMarketing);
  }, [open, required, initialMarketing]);

  const submit = async () => {
    try {
      await save.mutateAsync({ marketing });
      toast.success(required ? "Termos aceitos." : "Preferência salva.");
      onOpenChange(false);
    } catch {
      toast.error("Não foi possível registrar o aceite. Tente novamente.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && required) return; onOpenChange(next); }}>
      <DialogContent
        className={cn("sm:max-w-2xl", required && "[&>button.absolute]:hidden")}
        onEscapeKeyDown={(e) => { if (required) e.preventDefault(); }}
        onPointerDownOutside={(e) => { if (required) e.preventDefault(); }}
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <DialogHeader className="text-left">
          <DialogTitle className="text-xl">Termos de uso e privacidade</DialogTitle>
          <DialogDescription>
            {required
              ? "Para continuar usando o CRM, leia e aceite como tratamos os seus dados, conforme a LGPD."
              : "Você pode mudar a autorização de uso em cases e anúncios quando quiser."}
          </DialogDescription>
        </DialogHeader>
        <ScrollArea className="h-64 rounded-lg border border-border bg-muted/30 p-4">
          <TermsBody />
        </ScrollArea>
        <div className="space-y-3">
          {required && (
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 text-sm">
              <Checkbox checked={terms} onCheckedChange={(v) => setTerms(v === true)} aria-label="Aceito os termos" className="mt-0.5" />
              <span>
                {CONSENT_TERMS_LABEL}{" "}
                <Link to="/termos" target="_blank" className="text-primary underline">Abrir em outra aba</Link>
              </span>
            </label>
          )}
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 text-sm">
            <Checkbox checked={marketing} onCheckedChange={(v) => setMarketing(v === true)} aria-label="Autorizo uso em cases e anúncios" className="mt-0.5" />
            <span>
              {CONSENT_MARKETING_LABEL}
              <span className="mt-1 block text-xs text-muted-foreground">Opcional. Pode ser revogado a qualquer momento.</span>
            </span>
          </label>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {!required && (
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={save.isPending}>
              Cancelar
            </Button>
          )}
          <Button onClick={submit} disabled={!terms || save.isPending}>
            {save.isPending ? "Salvando..." : required ? "Aceitar e continuar" : "Salvar preferência"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default LgpdConsentDialog;
