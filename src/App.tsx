import { lazy, Suspense } from "react";
import { AppErrorBoundary } from "@/components/AppErrorBoundary";
import { createQueryClient } from "@/lib/queryClient";
const Academy = lazy(() => import("./pages/Academy"));
const TermosPage = lazy(() => import("./pages/TermosPage"));
const ExclusaoDadosPage = lazy(() => import("./pages/ExclusaoDadosPage"));
const WhatsAppBioRedirectPage = lazy(() => import("./pages/WhatsAppBioRedirectPage"));
const WhatsAppConfigPage = lazy(() => import("./pages/WhatsAppConfigPage"));
const IntegracoesPage = lazy(() => import("./pages/IntegracoesPage"));
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { useUserRole } from "@/hooks/useUserRole";
import { useAccountBlocked } from "@/hooks/useAccountBlocked";
import ContaBloqueadaPage from "@/pages/ContaBloqueadaPage";
import { ImpersonationProvider } from "@/contexts/ImpersonationContext";
import AccountAccessGate from "@/components/account/AccountAccessGate";
const GoogleCalendarOAuthCallbackPage = lazy(() => import("./pages/GoogleCalendarOAuthCallbackPage"));
const InstagramOAuthCallbackPage = lazy(() => import("./pages/InstagramOAuthCallbackPage"));
const AssinaturaPage = lazy(() => import("./pages/AssinaturaPage"));
import { ReviewLocaleProvider, reviewLocaleFor, seesReviewEnglish } from "@/i18n/ReviewLocale";
import DashboardLayout from "@/components/DashboardLayout";
import Auth from "./pages/Auth";
const LeadsPage = lazy(() => import("./pages/LeadsPage"));
const TarefasPage = lazy(() => import("./pages/TarefasPage"));
const AdminPage = lazy(() => import("./pages/AdminPage"));
const AdminClientEntryPage = lazy(() => import("./pages/AdminClientEntryPage"));
const NotFound = lazy(() => import("./pages/NotFound"));
const DespesasPage = lazy(() => import("./pages/DespesasPage"));
const RelatoriosPage = lazy(() => import("./pages/RelatoriosPage"));
const FinanceiroPage = lazy(() => import("./pages/FinanceiroPage"));
const FinanceiroResumoPage = lazy(() => import("./pages/FinanceiroResumoPage"));
const ClientesPage = lazy(() => import("./pages/ClientesPage"));
const ClienteDetailPage = lazy(() => import("./pages/ClienteDetailPage"));
const CatalogoPage = lazy(() => import("./pages/CatalogoPage"));
const AgendaPage = lazy(() => import("./pages/AgendaPage"));
const EquipamentosPage = lazy(() => import("./pages/EquipamentosPage"));
const AnunciosPage = lazy(() => import("./pages/AnunciosPage"));
const InboxPage = lazy(() => import("./pages/InboxPage"));
const IAPage = lazy(() => import("./pages/IAPage"));
const ContratosPage = lazy(() => import("./pages/ContratosPage"));
const InicioPage = lazy(() => import("./pages/InicioPage"));
const EntregasPage = lazy(() => import("./pages/EntregasPage"));
const GaleriaDetailPage = lazy(() => import("./pages/GaleriaDetailPage"));
const GaleriaPublicaPage = lazy(() => import("./pages/GaleriaPublicaPage"));
const EstudioPage = lazy(() => import("./pages/estudio/EstudioPage"));
const NovoProjetoPage = lazy(() => import("./pages/estudio/NovoProjetoPage"));
const ProjetoPage = lazy(() => import("./pages/estudio/ProjetoPage"));
const CalendarioPage = lazy(() => import("./pages/estudio/CalendarioPage"));
import { useWhatsAppDisconnectAlert } from "@/hooks/useWhatsAppDisconnectAlert";

const queryClient = createQueryClient();

const LoadingScreen = () => (
  <div className="min-h-screen bg-background flex items-center justify-center">
    <div className="animate-pulse text-muted-foreground">Carregando...</div>
  </div>
);

const WhatsAppDisconnectWatcher = () => {
  useWhatsAppDisconnectAlert();
  return null;
};

// Cada tela carrega sob demanda; um erro numa tela não derruba o menu nem o resto do CRM.
const PageOutlet = () => {
  const location = useLocation();
  return (
    <AppErrorBoundary resetKey={location.pathname}>
      <Suspense fallback={<div className="flex min-h-[40vh] items-center justify-center text-muted-foreground animate-pulse">Carregando...</div>}>
        <Outlet />
      </Suspense>
    </AppErrorBoundary>
  );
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
          <PageOutlet />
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
          <PageOutlet />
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
      <PageOutlet />
    </DashboardLayout>
  );
};

const AppRoutes = () => {
  const location = useLocation();
  return (
    <AppErrorBoundary resetKey={location.pathname}>
    <Suspense fallback={<LoadingScreen />}>
    <Routes>
      <Route path="/w/:slug" element={<WhatsAppBioRedirectPage />} />
      <Route path="/academy" element={<Academy />} />
      <Route path="/termos" element={<TermosPage />} />
      <Route path="/exclusao-de-dados" element={<ExclusaoDadosPage />} />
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
        <Route path="/whatsapp" element={<WhatsAppConfigPage />} />
        <Route path="/integracoes" element={<IntegracoesPage />} />
        <Route path="/contratos" element={<ContratosPage />} />
        <Route path="/financeiro/cobrancas" element={<FinanceiroPage />} />
        <Route path="/financeiro/despesas" element={<DespesasPage />} />
        <Route path="/financeiro" element={<FinanceiroResumoPage />} />
      </Route>

      <Route element={<AdminProtectedLayout />}>
        <Route path="/anuncios" element={<AnunciosPage />} />
        <Route path="/ia" element={<IAPage />} />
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
    </Suspense>
    </AppErrorBoundary>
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
