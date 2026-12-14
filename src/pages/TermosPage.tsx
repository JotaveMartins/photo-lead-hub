import { useState } from "react";
import { Link } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import LgpdConsentDialog, { TermsBody } from "@/components/account/LgpdConsentDialog";
import { needsLgpdConsent, useLgpdConsent } from "@/hooks/useLgpdConsent";
import { TERMS_VERSION } from "@/lib/lgpdTerms";
import logo from "@/assets/logo.png";

/** Página pública dos termos; logado, mostra o aceite registrado e permite mudar a autorização de cases. */
const TermosPage = () => {
  const { user } = useAuth();
  const consent = useLgpdConsent();
  const [editing, setEditing] = useState(false);
  const current = consent.data && !needsLgpdConsent(consent.data) ? consent.data : null;

  return (
    <div className="min-h-screen bg-background px-4 py-10 sm:py-16">
      <main className="mx-auto max-w-3xl space-y-8">
        <header className="space-y-3 text-center">
          <img src={logo} alt="CRM" className="mx-auto h-14 w-14 object-contain" />
          <h1 className="font-display text-3xl font-semibold text-foreground">Termos de Uso e Política de Privacidade</h1>
          <p className="text-sm text-muted-foreground">
            Versão de {format(parseISO(TERMS_VERSION), "dd/MM/yyyy")}
          </p>
        </header>

        {user && (
          <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              {current ? (
                <p>
                  Você aceitou esta versão em {format(parseISO(current.accepted_at), "dd/MM/yyyy 'às' HH:mm")}.{" "}
                  Citação da sua empresa nos materiais: <strong>{current.marketing_consent ? "permitida" : "não permitida"}</strong>.
                </p>
              ) : (
                <p>Você ainda não aceitou esta versão. O aceite é pedido ao entrar no CRM.</p>
              )}
            </div>
            {current && (
              <Button variant="outline" onClick={() => setEditing(true)}>
                Alterar preferência
              </Button>
            )}
          </section>
        )}

        <article className="rounded-xl border border-border bg-card p-6">
          <TermsBody />
        </article>

        <Link to={user ? "/inicio" : "/auth"} className="inline-flex items-center gap-2 text-sm text-primary">
          <ArrowLeft className="h-4 w-4" /> Voltar
        </Link>
      </main>
      {current && (
        <LgpdConsentDialog open={editing} onOpenChange={setEditing} initialMarketing={current.marketing_consent} />
      )}
    </div>
  );
};

export default TermosPage;
