import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Briefcase } from "lucide-react";
import BusinessSegmentDialog from "@/components/account/BusinessSegmentDialog";
import { useBusinessSegment } from "@/hooks/useBusinessSegment";
import { segmentLabel } from "@/lib/businessSegments";
import ServicosPage from "./ServicosPage";
import PacotesPage from "./PacotesPage";

type CatalogoTab = "servicos" | "pacotes";

const CatalogoPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { segmento } = useBusinessSegment();
  const [segmentOpen, setSegmentOpen] = useState(false);
  const tab: CatalogoTab = searchParams.get("tab") === "pacotes" ? "pacotes" : "servicos";

  const selectTab = (t: CatalogoTab) => {
    const next = new URLSearchParams(searchParams);
    next.set("tab", t);
    setSearchParams(next, { replace: true });
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div role="tablist" aria-label="Catálogo" className="inline-flex items-center gap-1 p-1 rounded-lg bg-muted/50 border border-border">
        {(["servicos", "pacotes"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => selectTab(t)}
            className={`min-h-10 px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
              tab === t
                ? "bg-primary text-primary-foreground shadow-glow"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t === "servicos" ? "Produtos e serviços" : "Pacotes"}
          </button>
        ))}
      </div>
        <button
          type="button"
          onClick={() => setSegmentOpen(true)}
          className="inline-flex items-center gap-2 min-h-10 px-3 rounded-lg border border-border text-sm text-muted-foreground hover:text-foreground"
        >
          <Briefcase className="w-4 h-4" />
          Segmento: <span className="text-foreground font-medium">{segmentLabel(segmento) ?? "não definido"}</span>
          <span className="text-primary">Alterar</span>
        </button>
      </div>
      <BusinessSegmentDialog open={segmentOpen} onOpenChange={setSegmentOpen} />
      {tab === "servicos" ? <ServicosPage /> : <PacotesPage />}
    </>
  );
};

export default CatalogoPage;
