import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { needsLgpdConsent, useLgpdConsent } from "@/hooks/useLgpdConsent";
import LgpdConsentDialog from "@/components/account/LgpdConsentDialog";
import { WELCOME_CLOSED_EVENT, welcomeSeen } from "@/components/account/BusinessSegmentGate";

/**
 * Pede o aceite dos termos vigentes antes de usar o CRM, logo depois das boas-vindas.
 * Se a consulta falhar (por exemplo, migração ainda não aplicada), não bloqueia ninguém.
 */
const LgpdConsentGate = () => {
  const { user } = useAuth();
  const consent = useLgpdConsent();
  const [welcomeDone, setWelcomeDone] = useState(false);

  useEffect(() => {
    if (!user) return;
    setWelcomeDone(welcomeSeen(user.id));
    const onClosed = () => setWelcomeDone(true);
    window.addEventListener(WELCOME_CLOSED_EVENT, onClosed);
    return () => window.removeEventListener(WELCOME_CLOSED_EVENT, onClosed);
  }, [user]);

  const open = !!user && welcomeDone && consent.isSuccess && needsLgpdConsent(consent.data);
  return (
    <LgpdConsentDialog
      open={open}
      onOpenChange={() => undefined}
      required
      initialMarketing={consent.data?.marketing_consent ?? false}
    />
  );
};

export default LgpdConsentGate;
