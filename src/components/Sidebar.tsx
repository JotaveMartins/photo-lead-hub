import { Link } from "react-router-dom";
import { useReviewLocale } from "@/i18n/ReviewLocale";
import {
  GraduationCap,
  Users,
  CheckSquare,
  LogOut,
  UserCog,
  BarChart3,
  Wrench,
  Package,
  Calendar,
  DollarSign,
  UserCheck,
  Receipt,
  TrendingDown,
  FileText,
  X,
  HardHat,
  Megaphone,
  Bot,
  MessageSquare,
  Inbox,
  Plug,
  Home,
  ChevronDown,
  Sparkles,
  Boxes,
  ShieldCheck,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { ReactElement, useEffect, useState } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import logo from "@/assets/logo.png";
import { useAuth } from "@/contexts/AuthContext";
import { useUserRole } from "@/hooks/useUserRole";
import { useTodayClienteTasks, useAllPendingTasks } from "@/hooks/useLeadTasks";
import { useEvents } from "@/hooks/useEvents";
import { isToday, isBefore, startOfDay } from "date-fns";
import { parseLocalDate } from "@/lib/utils";
import { useInboxTotalUnread } from "@/hooks/useInbox";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import { CRM_VERSION } from "@/lib/version";
import { useBusinessSegment } from "@/hooks/useBusinessSegment";
import { BRAND } from "@/lib/brand";
import { useAcademySections } from "@/hooks/useAcademySections";

interface SidebarProps {
  activeItem: string;
  sectionTitle?: string;
  onItemClick: (item: string) => void;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
  /** Só no computador: menu recolhido mostra apenas os ícones. */
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  /** Aluno só da Academy: as telas do CRM aparecem com cadeado e abrem o convite para assinar. */
  crmLocked?: boolean;
}

type MenuItem = { id: string; label: string; icon: any };
type MenuSection = { title: string; items: MenuItem[] };

const vendasItems: MenuItem[] = [
  { id: 'leads', label: 'Leads', icon: Users },
  { id: 'tarefas', label: 'Tarefas', icon: CheckSquare },
  { id: 'relatorios', label: 'Relatórios', icon: BarChart3 },
  { id: 'inbox', label: 'Inbox', icon: Inbox },
];

const clientesItems: MenuItem[] = [
  { id: 'clientes', label: 'Clientes', icon: UserCheck },
  { id: 'entregas', label: 'Entregas', icon: Package },
  { id: 'agenda', label: 'Agenda', icon: Calendar },
  { id: 'equipamentos', label: 'Equipamentos', icon: Boxes },
  { id: 'contratos', label: 'Contratos', icon: FileText },
  { id: 'catalogo', label: 'Catálogo', icon: Wrench },
];

const financeiroItems: MenuItem[] = [
  { id: 'financeiro', label: 'Dashboard', icon: DollarSign },
  { id: 'financeiro/cobrancas', label: 'Cobranças', icon: Receipt },
  { id: 'financeiro/despesas', label: 'Despesas', icon: TrendingDown },
];

const configItems: MenuItem[] = [
  { id: 'whatsapp', label: 'WhatsApp', icon: MessageSquare },
  { id: 'integracoes', label: 'Integrações', icon: Plug },
];

const adminMenuItems: MenuItem[] = [
  { id: 'admin', label: 'Clientes', icon: UserCog },
  { id: 'estudio', label: 'Estúdio IA', icon: Sparkles },
];

/** Nome do item em tooltip quando o menu está recolhido (só ícones). */
const MenuTooltip = ({ label, children }: { label?: string; children: ReactElement }) =>
  label ? (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  ) : (
    children
  );

const Sidebar = ({
  activeItem,
  sectionTitle,
  onItemClick,
  mobileOpen = false,
  onMobileClose,
  collapsed = false,
  onToggleCollapsed,
  crmLocked = false,
}: SidebarProps) => {
  // Classes aplicadas só no computador quando o menu está recolhido. No celular o menu abre sempre completo.
  const whenCollapsed = (classes: string) => (collapsed ? classes : "");
  const { t } = useReviewLocale();
  const { signOut } = useAuth();
  const { isAdmin, isTester, hasEstudio } = useUserRole();
  const { isImpersonating } = useImpersonation();
  const { data: clienteTasksToday = [] } = useTodayClienteTasks();
  const { data: allPending = [] } = useAllPendingTasks();
  const { data: events = [] } = useEvents();
  const { data: inboxUnread = 0 } = useInboxTotalUnread();
  const { showEntregas } = useBusinessSegment();
  const { data: academySections } = useAcademySections();
  const clienteBadge = clienteTasksToday.length;
  const today = startOfDay(new Date());
  const tarefasBadge = allPending.filter((t) => {
    const d = parseLocalDate(t.due_date);
    return isToday(d) || isBefore(d, today);
  }).length;
  const agendaBadge = events.filter((e: any) => isToday(new Date(e.data_evento))).length;

  const handleItemClick = (id: string) => {
    onItemClick(id);
    onMobileClose?.();
  };

  const badgeFor = (id: string): number => {
    if (id === 'clientes') return clienteBadge;
    if (id === 'tarefas') return tarefasBadge;
    if (id === 'agenda') return agendaBadge;
    if (id === 'inbox') return inboxUnread;
    return 0;
  };

  const renderItem = (item: MenuItem) => {
    const Icon = item.icon;
    const isActive = activeItem === item.id;
    const badgeCount = badgeFor(item.id);
    const locked = crmLocked && item.id !== 'academy';
    const name = locked ? `${t(item.label)} (${t('bloqueado')})` : t(item.label);
    return (
      <MenuTooltip key={item.id} label={collapsed ? name : undefined}>
      <button
        onClick={() => handleItemClick(item.id)}
        aria-label={collapsed || locked ? name : undefined}
        className={`relative w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group
          ${whenCollapsed('lg:justify-center lg:px-0')}
          ${isActive ? 'bg-primary text-primary-foreground shadow-glow' : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'}`}
      >
        <Icon className={`w-5 h-5 shrink-0 ${isActive ? '' : 'group-hover:text-primary'} ${locked && !isActive ? 'opacity-60' : ''}`} />
        <span className={`flex-1 text-left ${whenCollapsed('lg:hidden')}`}>{t(item.label)}</span>
        {locked && (
          <Lock aria-hidden className={`ml-auto h-3.5 w-3.5 shrink-0 ${isActive ? '' : 'text-muted-foreground'} ${whenCollapsed('lg:absolute lg:right-1.5 lg:top-1 lg:h-3 lg:w-3')}`} />
        )}
        {badgeCount > 0 && (
          <span className={`ml-auto inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold ${whenCollapsed('lg:absolute lg:right-1.5 lg:top-1 lg:h-2 lg:min-w-0 lg:w-2 lg:p-0 lg:text-[0px]')}`}>
            {badgeCount > 99 ? '99+' : badgeCount}
          </span>
        )}
      </button>
      </MenuTooltip>
    );
  };

  const renderSection = (title: string, items: MenuItem[]) => (
    <div className="pt-3 first:pt-0">
      <div className="px-4 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
        {t(title)}
      </div>
      <div className="space-y-0.5">{items.map(renderItem)}</div>
    </div>
  );

  // IA de atendimento: fase de teste, só na conta do administrador (fora da impersonação).
  const configFiltered = isAdmin && !isImpersonating
    ? [configItems[0], { id: 'ia', label: 'IA de atendimento', icon: Bot }, ...configItems.slice(1)]
    : configItems;

  const sections: { key: string; title: string; items: MenuItem[] }[] = [
    { key: 'vendas', title: 'Vendas', items: vendasItems },
    { key: 'clientes', title: 'Clientes', items: showEntregas || crmLocked ? clientesItems : clientesItems.filter((i) => i.id !== 'entregas') },
    { key: 'financeiro', title: 'Financeiro', items: financeiroItems },
    { key: 'config', title: 'Configurações', items: configFiltered },
  ];

  const STORAGE_KEY = 'sidebar-open-sections-v2';
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return { vendas: true, clientes: true, financeiro: true, config: false };
  });

  // Auto-open section containing active route
  useEffect(() => {
    const activeSection = sections.find((s) => s.items.some((i) => i.id === activeItem));
    if (activeSection && !openSections[activeSection.key]) {
      setOpenSections((prev) => ({ ...prev, [activeSection.key]: true }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeItem]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(openSections));
    } catch {}
  }, [openSections]);

  const toggleSection = (key: string) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));

  const renderCollapsibleSection = (
    key: string,
    title: string,
    items: MenuItem[],
  ) => {
    const isOpen = !!openSections[key];
    const sectionBadge = items.reduce((sum, i) => sum + badgeFor(i.id), 0);
    const hasActive = items.some((i) => i.id === activeItem);
    return (
      <div key={key} className={`pt-3 first:pt-0 ${whenCollapsed('lg:mt-3 lg:border-t lg:border-sidebar-border')}`}>
        <button
          onClick={() => toggleSection(key)}
          className={`w-full flex items-center gap-2 px-4 py-1.5 rounded-md transition-colors ${whenCollapsed('lg:hidden')}
            ${hasActive ? 'text-foreground' : 'text-muted-foreground/70 hover:text-foreground'}`}
        >
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-200 ${isOpen ? '' : '-rotate-90'}`}
          />
          <span className="text-[10px] font-semibold uppercase tracking-wider flex-1 text-left">
            {t(title)}
          </span>
          {!isOpen && sectionBadge > 0 && (
            <span className="inline-flex items-center justify-center min-w-[18px] h-4 px-1 rounded-full bg-destructive text-destructive-foreground text-[9px] font-bold">
              {sectionBadge > 99 ? '99+' : sectionBadge}
            </span>
          )}
        </button>
        {(isOpen || collapsed) && (
          <div className={`space-y-0.5 mt-1 ${isOpen ? '' : 'hidden lg:block'}`}>{items.map(renderItem)}</div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden"
          onClick={onMobileClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed left-0 top-0 h-[100dvh] data-[impersonating=true]:top-8 data-[impersonating=true]:h-[calc(100dvh-2rem)] w-[82%] max-w-[280px] ${collapsed ? 'lg:w-[72px]' : 'lg:w-64'} lg:max-w-none bg-sidebar border-r border-sidebar-border flex flex-col z-50 transition-[transform,width] duration-200 ease-out shadow-2xl lg:shadow-none
          ${mobileOpen ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0`}
        data-impersonating={isImpersonating ? "true" : "false"}
      >
        <div className={`p-4 lg:p-6 border-b border-sidebar-border ${whenCollapsed('lg:px-3')}`}>
          <div className={`flex items-center justify-between gap-3 ${whenCollapsed('lg:justify-center')}`}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 shrink-0 rounded-lg overflow-hidden bg-primary/10 flex items-center justify-center">
                <img src={logo} alt="Logo" className="w-8 h-8 object-contain" />
              </div>
              <div className={whenCollapsed('lg:hidden')}>
                <h1 className="font-display font-bold text-lg text-foreground">{BRAND.name}</h1>
                <p className="text-xs text-muted-foreground">{BRAND.tagline}</p>
              </div>
            </div>
            <button
              onClick={onMobileClose}
              className="lg:hidden p-1.5 rounded-md hover:bg-sidebar-accent text-sidebar-foreground"
              aria-label="Fechar menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

       <nav className={`flex-1 p-3 overflow-y-auto overflow-x-hidden ${whenCollapsed('lg:px-2')}`}>
          {!isImpersonating && (
            <div className="mb-2 border-b border-sidebar-border pb-2">
              {renderItem({ id: 'academy', label: 'Avanzo Academy', icon: GraduationCap })}
              {sectionTitle && !['academy', 'admin'].includes(activeItem) && academySections?.has(activeItem) && (
                <Link
                  to={`/academy?secao=${encodeURIComponent(activeItem)}`}
                  onClick={onMobileClose}
                  className={`block py-1 pl-12 text-xs text-muted-foreground hover:text-primary ${whenCollapsed('lg:hidden')}`}
                >
                  Aulas de {sectionTitle}
                </Link>
              )}
            </div>
          )}
          {isTester ? (
            <div className="space-y-0.5">
              {renderItem({ id: 'estudio', label: 'Estúdio IA', icon: Sparkles })}
              {renderItem({ id: 'agenda', label: 'Agenda', icon: Calendar })}
              {renderItem({ id: 'integracoes', label: 'Integrações', icon: Plug })}
            </div>
          ) : (
            <>
              {/* A página inicial do aluno só da Academy é a própria Academy. */}
              {!crmLocked && renderItem({ id: 'inicio', label: 'Início', icon: Home })}
              {sections.map((s) => renderCollapsibleSection(s.key, s.title, s.items))}
            </>
          )}
       </nav>

      <div className={`p-4 border-t border-sidebar-border space-y-1 ${whenCollapsed('lg:px-2')}`}>
        {/* Admin items - at the bottom */}
        {(isAdmin ? adminMenuItems : !isTester && hasEstudio ? adminMenuItems.filter((i) => i.id !== 'admin') : []).map((item) => {
          const Icon = item.icon;
          const isActive = activeItem === item.id;
          return (
            <MenuTooltip key={item.id} label={collapsed ? t(item.label) : undefined}>
            <button
              onClick={() => handleItemClick(item.id)}
              aria-label={collapsed ? t(item.label) : undefined}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 group
                ${whenCollapsed('lg:justify-center lg:px-0')}
                ${isActive ? 'bg-primary text-primary-foreground shadow-glow' : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'}`}
            >
              <Icon className={`w-5 h-5 shrink-0 ${isActive ? '' : 'group-hover:text-primary'}`} />
              <span className={whenCollapsed('lg:hidden')}>{t(item.label)}</span>
            </button>
            </MenuTooltip>
          );
        })}
        <MenuTooltip label={collapsed ? t("Privacidade e termos") : undefined}>
        <Link
          to="/termos"
          onClick={onMobileClose}
          aria-label={collapsed ? t("Privacidade e termos") : undefined}
          className={`w-full flex items-center gap-3 px-4 py-2 rounded-lg text-xs font-medium text-muted-foreground hover:text-primary transition-colors ${whenCollapsed('lg:justify-center lg:px-0')}`}
        >
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span className={whenCollapsed('lg:hidden')}>{t("Privacidade e termos")}</span>
        </Link>
        </MenuTooltip>
        <MenuTooltip label={collapsed ? t("Sair") : undefined}>
        <button
          onClick={signOut}
          aria-label={collapsed ? t("Sair") : undefined}
          className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all duration-200 ${whenCollapsed('lg:justify-center lg:px-0')}`}
        >
          <LogOut className="w-5 h-5 shrink-0" />
          <span className={whenCollapsed('lg:hidden')}>{t("Sair")}</span>
        </button>
        </MenuTooltip>
        {onToggleCollapsed && (
          <MenuTooltip label={collapsed ? "Expandir o menu (Ctrl+B)" : "Recolher o menu (Ctrl+B)"}>
          <button
            onClick={onToggleCollapsed}
            aria-label={collapsed ? "Expandir o menu" : "Recolher o menu"}
            className={`hidden lg:flex w-full items-center gap-3 px-4 py-2 rounded-lg text-xs font-medium text-muted-foreground hover:text-primary transition-colors ${whenCollapsed('lg:justify-center lg:px-0')}`}
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4 shrink-0" /> : <PanelLeftClose className="w-4 h-4 shrink-0" />}
            <span className={whenCollapsed('lg:hidden')}>Recolher menu</span>
          </button>
          </MenuTooltip>
        )}
        <div className={`px-4 pt-1 text-[11px] font-medium text-muted-foreground/70 ${whenCollapsed('lg:hidden')}`}>
          CRM v{CRM_VERSION}
        </div>
      </div>
      </aside>
    </>
  );
};

export default Sidebar;
