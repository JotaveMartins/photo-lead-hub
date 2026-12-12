import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useBusinessSegment } from "@/hooks/useBusinessSegment";
import BusinessSegmentDialog from "@/components/account/BusinessSegmentDialog";

export const WELCOME_CLOSED_EVENT = "crm:welcome-closed";

const welcomeSeen = (userId: string) => {
  try {
    return !!localStorage.getItem(`crm_welcome_seen_${userId}`);
  } catch {
    return true;
  }
};

/** Pede o segmento do negócio no primeiro acesso, depois das boas-vindas. */
const BusinessSegmentGate = () => {
  const { user } = useAuth();
  const { segmento, isSuccess } = useBusinessSegment();
  const [welcomeDone, setWelcomeDone] = useState(false);

  useEffect(() => {
    if (!user) return;
    setWelcomeDone(welcomeSeen(user.id));
    const onClosed = () => setWelcomeDone(true);
    window.addEventListener(WELCOME_CLOSED_EVENT, onClosed);
    return () => window.removeEventListener(WELCOME_CLOSED_EVENT, onClosed);
  }, [user]);

  const open = !!user && isSuccess && !segmento && welcomeDone;
  return <BusinessSegmentDialog open={open} onOpenChange={() => undefined} required />;
};

export default BusinessSegmentGate;
