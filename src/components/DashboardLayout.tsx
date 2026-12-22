import { useReviewLocale } from "@/i18n/ReviewLocale";
import { CSSProperties, ReactNode, useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import { useUserRole } from "@/hooks/useUserRole";
import Sidebar from "@/components/Sidebar";
import TrialBanner from "@/components/account/TrialBanner";
import WelcomeModal from "@/components/WelcomeModal";
import BusinessSegmentGate from "@/components/account/BusinessSegmentGate";
import LgpdConsentGate from "@/components/account/LgpdConsentGate";
import { X, Menu, GraduationCap } from "lucide-react";
import { useAccountAccess } from "@/hooks/useAccountAccess";
import { isAcademyOnly } from "@/lib/accountAccess";
import { useAcademySections } from "@/hooks/useAcademySections";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import logo from "@/assets/logo.png";

const MENU_COLLAPSED_KEY = "crm.menu.recolhido";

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

export const DASHBOARD_TITLES: Record<string, string> = {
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

const DashboardLayout = ({ children }: DashboardLayoutProps) => {
  const { t } = useReviewLocale();
  const { isImpersonating, impersonatedUserName, stopImpersonation } = useImpersonation();
  const { isTester } = useUserRole();
  const { data: access } = useAccountAccess();
  const academyOnly = !isImpersonating && isAcademyOnly(access);
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Menu lateral aberto ou só com ícones no computador, lembrado entre as telas e as visitas (como no Avanzo OS).
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(MENU_COLLAPSED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const toggleCollapsed = useCallback(() => {
    setCollapsed((current) => {
      try {
        localStorage.setItem(MENU_COLLAPSED_KEY, current ? "0" : "1");
      } catch {
        /* navegador sem armazenamento local */
      }
      return !current;
    });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "b" || e.altKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']")) return;
      e.preventDefault();
      toggleCollapsed();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleCollapsed]);

  const getActiveItem = () => dashboardActiveItem(location.pathname);

  const currentTitle = DASHBOARD_TITLES[getActiveItem()] ?? "CRM";
  const { data: academySections } = useAcademySections();
  const lessonsHere = !isImpersonating && academySections?.has(getActiveItem()) ? getActiveItem() : null;

  const handleItemClick = (item: string) => {
    navigate(DASHBOARD_ROUTES[item] || "/leads");
  };

  const handleStopImpersonation = () => {
    stopImpersonation();
    navigate("/admin");
  };

  return (
    <div
      className={`min-h-screen bg-background ${isImpersonating ? "pt-8" : ""}`}
      style={{ "--crm-sidebar-width": collapsed ? "72px" : "16rem" } as CSSProperties}
    >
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
        collapsed={collapsed}
        onToggleCollapsed={toggleCollapsed}
        crmLocked={academyOnly}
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
        {lessonsHere ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Link
                to={`/academy?secao=${encodeURIComponent(lessonsHere)}`}
                className="inline-flex items-center justify-center w-11 h-11 rounded-md text-primary hover:bg-muted"
                aria-label={t("Aulas desta tela")}
              >
                <GraduationCap className="w-6 h-6" />
              </Link>
            </TooltipTrigger>
            <TooltipContent side="bottom">{t("Aulas desta tela")}</TooltipContent>
          </Tooltip>
        ) : (
          <div className="flex items-center justify-center w-11 h-11">
            <img src={logo} alt="Logo" className="w-7 h-7 object-contain" />
          </div>
        )}
      </div>
      <main className={`${collapsed ? "lg:ml-[72px]" : "lg:ml-64"} px-3 py-4 sm:p-6 lg:p-8 transition-[margin] duration-200 ease-out`}>
        <div className="fixed top-0 right-0 w-[500px] h-[500px] bg-gradient-glow pointer-events-none opacity-50" />
        <TrialBanner impersonating={isImpersonating} />
        {children}
      </main>
      {!isTester && !isImpersonating && <WelcomeModal academyOnly={academyOnly} />}
      {!isTester && !isImpersonating && <LgpdConsentGate />}
      {!isTester && !isImpersonating && !academyOnly && <BusinessSegmentGate />}
    </div>
  );
};

export default DashboardLayout;
