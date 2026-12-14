import Academy from "./pages/Academy";
import TermosPage from "./pages/TermosPage";
import WhatsAppBioRedirectPage from "./pages/WhatsAppBioRedirectPage";
 import WhatsAppConfigPage from "./pages/WhatsAppConfigPage";
import IntegracoesPage from "./pages/IntegracoesPage";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { useUserRole } from "@/hooks/useUserRole";
import { useAccountBlocked } from "@/hooks/useAccountBlocked";
import ContaBloqueadaPage from "@/pages/ContaBloqueadaPage";
import { ImpersonationProvider } from "@/contexts/ImpersonationContext";
import AccountAccessGate from "@/components/account/AccountAccessGate";
import GoogleCalendarOAuthCallbackPage from "./pages/GoogleCalendarOAuthCallbackPage";
import InstagramOAuthCallbackPage from "./pages/InstagramOAuthCallbackPage";
import AssinaturaPage from "./pages/AssinaturaPage";
import { ReviewLocaleProvider, reviewLocaleFor, seesReviewEnglish } from "@/i18n/ReviewLocale";
import DashboardLayout from "@/components/DashboardLayout";
import Auth from "./pages/Auth";
import LeadsPage from "./pages/LeadsPage";
import TarefasPage from "./pages/TarefasPage";
import AdminPage from "./pages/AdminPage";
import AdminClientEntryPage from "./pages/AdminClientEntryPage";
import NotFound from "./pages/NotFound";
import DespesasPage from "./pages/DespesasPage";
import RelatoriosPage from "./pages/RelatoriosPage";
import FinanceiroPage from "./pages/FinanceiroPage";
import FinanceiroResumoPage from "./pages/FinanceiroResumoPage";
import ClientesPage from "./pages/ClientesPage";
import ClienteDetailPage from "./pages/ClienteDetailPage";
import CatalogoPage from "./pages/CatalogoPage";
import AgendaPage from "./pages/AgendaPage";
import EquipamentosPage from "./pages/EquipamentosPage";
import AnunciosPage from "./pages/AnunciosPage";
import InboxPage from "./pages/InboxPage";
import ContratosPage from "./pages/ContratosPage";
import InicioPage from "./pages/InicioPage";
import EntregasPage from "./pages/EntregasPage";
import GaleriaDetailPage from "./pages/GaleriaDetailPage";
import GaleriaPublicaPage from "./pages/GaleriaPublicaPage";
import EstudioPage from "./pages/estudio/EstudioPage";
import NovoProjetoPage from "./pages/estudio/NovoProjetoPage";
import ProjetoPage from "./pages/estudio/ProjetoPage";
import CalendarioPage from "./pages/estudio/CalendarioPage";
import { useWhatsAppDisconnectAlert } from "@/hooks/useWhatsAppDisconnectAlert";

const queryClient = new QueryClient();

const LoadingScreen = () => (
  <div className="min-h-screen bg-background flex items-center justify-center">
    <div className="animate-pulse text-muted-foreground">Carregando...</div>
  </div>
);

const WhatsAppDisconnectWatcher = () => {
  useWhatsAppDisconnectAlert();
  return null;
};

const ProtectedLayout = () => {
  const { user, loading } = useAuth();
  const { isTester, isAdmin, isLoading: isRoleLoading } = useUserRole();
  const { isBlocked, isLoading: isBlockedLoading } = useAccountBlocked();
  const location = useLocation();

  if (loading || (user && (isRoleLoading || isBlockedLoading))) return <LoadingScreen />;
  if (!user) return <Navigate to="/auth" replace />;
  if (isBlocked && !isAdmin) return <ContaBloqueadaPage />;
  if (isTester && !isTesterAllowed(location.pathname)) {
    return <Navigate to="/estudio" replace />;
  }

  return (
    <ReviewLocaleProvider locale={reviewLocaleFor(seesReviewEnglish({ isAdmin, isTester }), location.pathname)}>
      <AccountAccessGate>
        <DashboardLayout>
          <WhatsAppDisconnectWatcher />
          <Outlet />
        </DashboardLayout>
      </AccountAccessGate>
    </ReviewLocaleProvider>
  );
};

const isTesterAllowed = (pathname: string) =>
  pathname.startsWith("/estudio") || pathname === "/integracoes" || pathname === "/agenda";

const EstudioProtectedLayout = () => {
  const location = useLocation();
  const { user, loading } = useAuth();
  const { hasEstudio, isAdmin, isTester, isLoading: isRoleLoading } = useUserRole();
  const { isBlocked, isLoading: isBlockedLoading } = useAccountBlocked();

  if (loading || isRoleLoading || isBlockedLoading) return <LoadingScreen />;
  if (!user) return <Navigate to="/auth" replace />;
  if (isBlocked && !isAdmin) return <ContaBloqueadaPage />;
  if (!hasEstudio) return <Navigate to="/leads" replace />;

  return (
    <ReviewLocaleProvider locale={reviewLocaleFor(seesReviewEnglish({ isAdmin, isTester }), location.pathname)}>
      <AccountAccessGate>
        <DashboardLayout>
          <Outlet />
        </DashboardLayout>
      </AccountAccessGate>
    </ReviewLocaleProvider>
  );
};

const AdminProtectedLayout = () => {
  const location = useLocation();
  const { user, loading } = useAuth();
  const { isAdmin, isLoading: isRoleLoading } = useUserRole();

  if (loading || isRoleLoading) return <LoadingScreen />;
  if (!user) return <Navigate to="/auth" state={{ returnTo: location.pathname }} replace />;
  if (!isAdmin) return location.pathname.startsWith("/admin/clientes/")
    ? <p role="alert" className="p-6">Acesso restrito aos administradores do CRM.</p>
    : <Navigate to="/leads" replace />;

  return (
    <DashboardLayout>
      <Outlet />
    </DashboardLayout>
  );
};

const AppRoutes = () => {
  return (
    <Routes>
      <Route path="/w/:slug" element={<WhatsAppBioRedirectPage />} />
      <Route path="/academy" element={<Academy />} />
      <Route path="/termos" element={<TermosPage />} />
      <Route path="/auth" element={<Auth />} />
      <Route path="/oauth/google-calendar/callback" element={<GoogleCalendarOAuthCallbackPage />} />
      <Route path="/oauth/instagram/callback" element={<InstagramOAuthCallbackPage />} />
      <Route path="/cadastro" element={<Auth mode="signup" />} />
      <Route path="/assinatura" element={<AssinaturaPage />} />
      <Route path="/g/:slug" element={<GaleriaPublicaPage />} />
      <Route path="/galeria/:slug" element={<GaleriaPublicaPage />} />

      <Route path="/" element={<Navigate to="/inicio" replace />} />

      <Route element={<ProtectedLayout />}>
        <Route path="/inicio" element={<InicioPage />} />
        <Route path="/leads" element={<LeadsPage />} />
        <Route path="/tarefas" element={<TarefasPage />} />
        <Route path="/relatorios" element={<RelatoriosPage />} />
        <Route path="/catalogo" element={<CatalogoPage />} />
        <Route path="/servicos" element={<Navigate to="/catalogo?tab=servicos" replace />} />
        <Route path="/pacotes" element={<Navigate to="/catalogo?tab=pacotes" replace />} />
        <Route path="/agenda" element={<AgendaPage />} />
        <Route path="/equipamentos" element={<EquipamentosPage />} />
        <Route path="/clientes" element={<ClientesPage />} />
        <Route path="/clientes/:id" element={<ClienteDetailPage />} />
        <Route path="/entregas" element={<EntregasPage />} />
        <Route path="/galerias/:id" element={<GaleriaDetailPage />} />
        <Route path="/equipe" element={<Navigate to="/agenda?tab=equipe" replace />} />
        <Route path="/inbox" element={<InboxPage />} />
        <Route path="/ia" element={<Navigate to="/inbox" replace />} />
        <Route path="/whatsapp" element={<WhatsAppConfigPage />} />
        <Route path="/integracoes" element={<IntegracoesPage />} />
        <Route path="/contratos" element={<ContratosPage />} />
        <Route path="/financeiro/cobrancas" element={<FinanceiroPage />} />
        <Route path="/financeiro/despesas" element={<DespesasPage />} />
        <Route path="/financeiro" element={<FinanceiroResumoPage />} />
      </Route>

      <Route element={<AdminProtectedLayout />}>
        <Route path="/anuncios" element={<AnunciosPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/admin/clientes/:userId" element={<AdminClientEntryPage />} />
      </Route>

      <Route element={<EstudioProtectedLayout />}>
        <Route path="/estudio" element={<EstudioPage />} />
        <Route path="/estudio/novo" element={<NovoProjetoPage />} />
        <Route path="/estudio/calendario" element={<CalendarioPage />} />
        <Route path="/estudio/:id" element={<ProjetoPage />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <ImpersonationProvider>
            <AppRoutes />
          </ImpersonationProvider>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
