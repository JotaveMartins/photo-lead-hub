import { Link, useLocation } from "react-router-dom";
import { Lock, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { DASHBOARD_TITLES, dashboardActiveItem } from "@/components/DashboardLayout";
import { crmUnlockUrl } from "@/lib/accountAccess";

/** Tela do CRM vista por quem só tem a Academy: convite para falar com a Avanzo e assinar. */
const CrmLocked = () => {
  const { pathname } = useLocation();
  const section = DASHBOARD_TITLES[dashboardActiveItem(pathname)];
  return (
    <EmptyState
      icon={Lock}
      className="min-h-[60vh]"
      title={`${section}: disponível no Avanzo CRM`}
      description="Seu acesso atual é da Avanzo Academy. Para usar esta tela e todo o CRM, fale com a nossa equipe e assine um plano."
      action={
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild>
            <a href={crmUnlockUrl(section)} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="h-4 w-4" /> Falar com a equipe
            </a>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/assinatura">Ver planos</Link>
          </Button>
        </div>
      }
    />
  );
};

export default CrmLocked;
