import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAccountAccess } from "@/hooks/useAccountAccess";
import { useUserRole } from "@/hooks/useUserRole";
import { isAcademyOnly } from "@/lib/accountAccess";
import DashboardLayout from "@/components/DashboardLayout";
import CrmLocked from "@/components/account/CrmLocked";
import { ErrorState } from "@/components/ui/error-state";

const AccountAccessGate = ({ children }: { children: ReactNode }) => {
  const { isAdmin } = useUserRole();
  const access = useAccountAccess();
  const { pathname } = useLocation();
  if (isAdmin) return <>{children}</>;
  if (access.isLoading) return <p className="py-20 text-center text-muted-foreground">Verificando seu acesso...</p>;
  if (access.isError || !access.data) return <ErrorState title="Não foi possível verificar seu acesso" onRetry={() => access.refetch()} />;
  if (isAcademyOnly(access.data)) {
    // O login leva para /inicio: a casa do aluno é a Academy. As outras telas abrem com cadeado.
    if (pathname === "/inicio") return <Navigate to="/academy" replace />;
    return <DashboardLayout><CrmLocked /></DashboardLayout>;
  }
  if (!access.data.allowed) return <Navigate to="/assinatura" replace />;
  return <>{children}</>;
};
export default AccountAccessGate;
