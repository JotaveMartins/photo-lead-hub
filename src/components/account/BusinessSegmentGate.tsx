import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useBusinessSegment } from "@/hooks/useBusinessSegment";
import BusinessSegmentDialog from "@/components/account/BusinessSegmentDialog";
import { needsLgpdConsent, useLgpdConsent } from "@/hooks/useLgpdConsent";

export const WELCOME_CLOSED_EVENT = "crm:welcome-closed";

export const welcomeSeen = (userId: string) => {
  try {
    return !!localStorage.getItem(`crm_welcome_seen_${userId}`);
  } catch {
    return true;
  }
};

/** Pede o segmento do negócio no primeiro acesso, depois das boas-vindas e do aceite LGPD. */
const BusinessSegmentGate = () => {
  const { user } = useAuth();
  const { segmento, isSuccess } = useBusinessSegment();
  const consent = useLgpdConsent();
  const consentPending = consent.isSuccess && needsLgpdConsent(consent.data);
  const [welcomeDone, setWelcomeDone] = useState(false);

  useEffect(() => {
    if (!user) return;
    setWelcomeDone(welcomeSeen(user.id));
    const onClosed = () => setWelcomeDone(true);
    window.addEventListener(WELCOME_CLOSED_EVENT, onClosed);
    return () => window.removeEventListener(WELCOME_CLOSED_EVENT, onClosed);
  }, [user]);

  const open = !!user && isSuccess && !segmento && welcomeDone && !consentPending;
  return <BusinessSegmentDialog open={open} onOpenChange={() => undefined} required />;
};

export default BusinessSegmentGate;
