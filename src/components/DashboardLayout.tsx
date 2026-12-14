import { useReviewLocale } from "@/i18n/ReviewLocale";
import { ReactNode, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import { useUserRole } from "@/hooks/useUserRole";
import Sidebar from "@/components/Sidebar";
import TrialBanner from "@/components/account/TrialBanner";
import WelcomeModal from "@/components/WelcomeModal";
import BusinessSegmentGate from "@/components/account/BusinessSegmentGate";
import LgpdConsentGate from "@/components/account/LgpdConsentGate";
import { X, Menu } from "lucide-react";
import logo from "@/assets/logo.png";

interface DashboardLayoutProps {
  children: ReactNode;
}

export const DASHBOARD_ROUTES: Record<string, string> = {
  academy: "/academy",
  inicio: "/inicio",
  leads: "/leads",
  tarefas: "/tarefas",
  relatorios: "/relatorios",
  catalogo: "/catalogo",
  agenda: "/agenda",
  equipamentos: "/equipamentos",
  clientes: "/clientes",
  entregas: "/entregas",
  anuncios: "/anuncios",
  contratos: "/contratos",
  financeiro: "/financeiro",
  "financeiro/cobrancas": "/financeiro/cobrancas",
  "financeiro/despesas": "/financeiro/despesas",
  admin: "/admin",
  ia: "/ia",
  whatsapp: "/whatsapp",
  inbox: "/inbox",
  integracoes: "/integracoes",
  estudio: "/estudio",
  "estudio/calendario": "/estudio/calendario",
};

export const dashboardActiveItem = (path: string) => {
  if (path === "/academy") return "academy";
  if (path === "/inicio") return "inicio";
  if (path === "/" || path === "/leads") return "leads";
  if (path === "/tarefas") return "tarefas";
  if (path === "/relatorios") return "relatorios";
  if (path === "/catalogo" || path === "/servicos" || path === "/pacotes") return "catalogo";
  if (path === "/agenda") return "agenda";
  if (path === "/equipamentos") return "equipamentos";
  if (path === "/clientes" || path.startsWith("/clientes/")) return "clientes";
  if (path === "/entregas") return "entregas";
  if (path.startsWith("/galerias")) return "entregas";
  if (path === "/anuncios") return "anuncios";
  if (path === "/contratos") return "contratos";
  if (path === "/financeiro/cobrancas") return "financeiro/cobrancas";
  if (path === "/financeiro/despesas") return "financeiro/despesas";
  if (path === "/financeiro") return "financeiro";
  if (path === "/admin") return "admin";
  if (path === "/ia") return "ia";
  if (path === "/whatsapp") return "whatsapp";
  if (path === "/inbox") return "inbox";
  if (path === "/integracoes") return "integracoes";
  if (path === "/estudio/calendario") return "estudio/calendario";
  if (path === "/estudio" || path.startsWith("/estudio/")) return "estudio";
  return "leads";
};

const DashboardLayout = ({ children }: DashboardLayoutProps) => {
  const { t } = useReviewLocale();
  const { isImpersonating, impersonatedUserName, stopImpersonation } = useImpersonation();
  const { isTester } = useUserRole();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const getActiveItem = () => dashboardActiveItem(location.pathname);

  const PAGE_TITLES: Record<string, string> = {
    academy: "Avanzo Academy",
    inicio: "Início",
    leads: "Leads",
    tarefas: "Tarefas",
    relatorios: "Relatórios",
    catalogo: "Serviços e Pacotes",
    agenda: "Agenda",
    equipamentos: "Equipamentos",
    clientes: "Clientes",
    entregas: "Entregas",
    anuncios: "Anúncios",
    contratos: "Contratos",
    financeiro: "Financeiro",
    "financeiro/cobrancas": "Cobranças",
    "financeiro/despesas": "Despesas",
    admin: "Admin",
    ia: "IA",
    whatsapp: "WhatsApp",
    inbox: "Inbox",
    integracoes: "Integrações",
    estudio: "Estúdio IA",
    "estudio/calendario": "Calendário de conteúdo",
  };
  const currentTitle = PAGE_TITLES[getActiveItem()] ?? "CRM";

  const handleItemClick = (item: string) => {
    navigate(DASHBOARD_ROUTES[item] || "/leads");
  };

  const handleStopImpersonation = () => {
    stopImpersonation();
    navigate("/admin");
  };

  return (
    <div className={`min-h-screen bg-background ${isImpersonating ? "pt-8" : ""}`}>
      {isImpersonating && (
        <div className="fixed top-0 inset-x-0 z-[60] h-8 flex items-center justify-between gap-3 px-4 bg-primary/15 backdrop-blur border-b border-primary/30">
          <span className="text-xs font-medium text-primary truncate">
            {t("Visualizando como")} <strong>{impersonatedUserName}</strong>
          </span>
          <button
            onClick={handleStopImpersonation}
            className="flex items-center gap-1 rounded-md bg-primary px-2.5 py-0.5 text-[11px] font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            <X className="w-3 h-3" />
            {t("Sair")}
          </button>
        </div>
      )}
      <Sidebar
        activeItem={getActiveItem()}
        sectionTitle={currentTitle}
        onItemClick={handleItemClick}
        mobileOpen={sidebarOpen}
        onMobileClose={() => setSidebarOpen(false)}
      />
      {/* Mobile top bar */}
      <div className="lg:hidden sticky top-0 z-30 flex items-center justify-between gap-2 px-3 py-2.5 bg-background/95 backdrop-blur border-b border-border">
        <button
          onClick={() => setSidebarOpen(true)}
          className="inline-flex items-center justify-center w-11 h-11 -ml-2 rounded-md hover:bg-muted text-foreground"
          aria-label={t("Abrir menu")}
        >
          <Menu className="w-6 h-6" />
        </button>
        <h1 className="flex-1 text-center font-display font-semibold text-base text-foreground truncate">
          {t(currentTitle)}
        </h1>
        <div className="flex items-center justify-center w-11 h-11">
          <img src={logo} alt="Logo" className="w-7 h-7 object-contain" />
        </div>
      </div>
      <main className="lg:ml-64 px-3 py-4 sm:p-6 lg:p-8">
        <div className="fixed top-0 right-0 w-[500px] h-[500px] bg-gradient-glow pointer-events-none opacity-50" />
        <TrialBanner impersonating={isImpersonating} />
        {children}
      </main>
      {!isTester && !isImpersonating && <WelcomeModal />}
      {!isTester && !isImpersonating && <LgpdConsentGate />}
      {!isTester && !isImpersonating && <BusinessSegmentGate />}
    </div>
  );
};

export default DashboardLayout;
