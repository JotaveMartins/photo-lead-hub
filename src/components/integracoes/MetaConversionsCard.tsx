import { useEffect, useMemo, useState } from "react";
import { Target, CheckCircle2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { usePipelineStages } from "@/hooks/usePipelineStages";
import {
  useMetaConversionEvents,
  useMetaConversionSettings,
  useProcessMetaConversions,
  useSaveMetaConversionSettings,
  type MetaConversionEvent,
  type MetaConversionSettingsInput,
} from "@/hooks/useMetaConversions";

const EVENT_LABEL: Record<MetaConversionEvent["event_name"], string> = {
  LeadSubmitted: "Lead novo",
  QualifiedLead: "Lead qualificado",
  Purchase: "Venda",
};

const STATUS_LABEL: Record<MetaConversionEvent["status"], { text: string; className: string }> = {
  pending: { text: "Na fila", className: "text-amber-500" },
  sent: { text: "Enviado", className: "text-emerald-500" },
  skipped: { text: "Não enviado", className: "text-muted-foreground" },
  error: { text: "Erro", className: "text-destructive" },
};

const EMPTY: MetaConversionSettingsInput = {
  enabled: false,
  dataset_id: "",
  page_id: "",
  waba_id: "",
  qualified_stage_ids: [],
  send_lead_submitted: false,
  send_purchase: true,
  send_without_ad_click: false,
  test_event_code: "",
};

const clean = (v: string | null) => (v ?? "").trim() || null;

/**
 * Envio de leads qualificados para a Meta (API de Conversões para mensagens comerciais).
 * Só o admin vê e altera, porque o envio usa o token da Avanzo.
 */
const MetaConversionsCard = () => {
  const { data: settings, isLoading } = useMetaConversionSettings();
  const { data: events = [] } = useMetaConversionEvents();
  const { stages, isLoading: stagesLoading } = usePipelineStages();
  const save = useSaveMetaConversionSettings();
  const processNow = useProcessMetaConversions();
  const [form, setForm] = useState<MetaConversionSettingsInput>(EMPTY);

  const selectableStages = useMemo(
    () => stages.filter((s) => s.stage_role !== "lost" && s.stage_role !== "won"),
    [stages],
  );

  // Preenche o formulário uma vez, quando a configuração e as etapas chegam.
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  useEffect(() => {
    if (isLoading || stagesLoading) return;
    const key = settings ? `saved:${settings.user_id}` : "new";
    if (loadedFor === key) return;
    setLoadedFor(key);
    if (settings) {
      const { user_id: _ignored, ...rest } = settings;
      setForm({ ...EMPTY, ...rest });
    } else {
      // Sugestão inicial: a etapa de triagem feita conta como lead qualificado.
      const triagem = stages.find((s) => s.legacy_status === "Triagem Feita");
      setForm({ ...EMPTY, qualified_stage_ids: triagem ? [triagem.id] : [] });
    }
  }, [settings, isLoading, stagesLoading, stages, loadedFor]);

  const set = <K extends keyof MetaConversionSettingsInput>(key: K, value: MetaConversionSettingsInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const toggleStage = (id: string, checked: boolean) =>
    set("qualified_stage_ids", checked
      ? [...form.qualified_stage_ids, id]
      : form.qualified_stage_ids.filter((s) => s !== id));

  const configured = !!settings?.enabled && !!settings?.dataset_id;
  const missingIds = form.enabled && (!clean(form.dataset_id) || (!clean(form.page_id) && !clean(form.waba_id)));

  const handleSave = () => {
    save.mutate({
      ...form,
      dataset_id: clean(form.dataset_id),
      page_id: clean(form.page_id),
      waba_id: clean(form.waba_id),
      test_event_code: clean(form.test_event_code),
    });
  };

  return (
    <div className="bg-card border border-border rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-blue-600/10 flex items-center justify-center">
            <Target className="w-5 h-5 text-blue-600" />
          </div>
          <div>
            <p className="font-semibold text-foreground text-sm">Meta: leads qualificados</p>
            <p className="text-xs text-muted-foreground">
              Avisa a Meta quando um lead de anúncio de WhatsApp é qualificado ou fecha, para as campanhas aprenderem com quem compra
            </p>
          </div>
        </div>
        {configured ? (
          <span className="inline-flex items-center gap-1 text-xs text-emerald-500 font-medium shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5" /> Ligado
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground shrink-0">
            <AlertCircle className="w-3.5 h-3.5" /> Desligado
          </span>
        )}
      </div>

      {isLoading ? (
        <p className="text-xs text-muted-foreground">Carregando...</p>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-lg border border-border p-3">
            <div>
              <p className="text-sm font-medium">Enviar eventos para a Meta</p>
              <p className="text-xs text-muted-foreground">Visível e editável só pelo administrador</p>
            </div>
            <Switch checked={form.enabled} onCheckedChange={(v) => set("enabled", v)} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs">ID do conjunto de dados (dataset / pixel)</Label>
              <Input value={form.dataset_id ?? ""} onChange={(e) => set("dataset_id", e.target.value)}
                placeholder="Gerenciador de Eventos > Fontes de dados" className="font-mono text-sm" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">ID da página do Facebook</Label>
              <Input value={form.page_id ?? ""} onChange={(e) => set("page_id", e.target.value)}
                placeholder="Página que roda os anúncios" className="font-mono text-sm" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">ID da conta do WhatsApp Business (opcional)</Label>
              <Input value={form.waba_id ?? ""} onChange={(e) => set("waba_id", e.target.value)}
                placeholder="WABA, se o número tiver" className="font-mono text-sm" />
            </div>
          </div>
          {missingIds && (
            <p className="text-xs text-destructive">
              Preencha o dataset e pelo menos a página ou a conta do WhatsApp Business.
            </p>
          )}

          <div className="space-y-2">
            <Label className="text-xs">Etapas que contam como lead qualificado</Label>
            <div className="grid gap-2 sm:grid-cols-2">
              {selectableStages.map((stage) => (
                <label key={stage.id} className="flex items-center gap-2 text-sm cursor-pointer">
                  <Checkbox
                    checked={form.qualified_stage_ids.includes(stage.id)}
                    onCheckedChange={(v) => toggleStage(stage.id, v === true)}
                  />
                  {stage.name}
                </label>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Cada lead gera no máximo um evento de qualificação, mesmo se passar por mais de uma dessas etapas.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm">Enviar venda (Purchase) com o valor ao ir para Fechado Ganho</span>
              <Switch checked={form.send_purchase} onCheckedChange={(v) => set("send_purchase", v)} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm">Enviar também lead novo (LeadSubmitted)</span>
              <Switch checked={form.send_lead_submitted} onCheckedChange={(v) => set("send_lead_submitted", v)} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm">
                Enviar leads sem clique de anúncio registrado
                <span className="block text-[11px] text-muted-foreground">
                  A Meta tenta achar a pessoa pelo telefone e pela página. Menos preciso.
                </span>
              </span>
              <Switch checked={form.send_without_ad_click} onCheckedChange={(v) => set("send_without_ad_click", v)} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Código de evento de teste (opcional)</Label>
            <Input value={form.test_event_code ?? ""} onChange={(e) => set("test_event_code", e.target.value)}
              placeholder="TEST12345, apague depois de testar" className="font-mono text-sm" />
            <p className="text-[11px] text-muted-foreground">
              Com o código preenchido, os eventos aparecem só na aba Testar eventos e não entram nas campanhas.
            </p>
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" size="sm" disabled={processNow.isPending || !configured}
              onClick={() => processNow.mutate()}>
              {processNow.isPending ? "Enviando..." : "Enviar fila agora"}
            </Button>
            <Button type="button" size="sm" className="bg-gradient-primary hover:opacity-90"
              disabled={save.isPending} onClick={handleSave}>
              {save.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </div>

          {events.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-foreground">Últimos eventos</p>
              <div className="rounded-lg border border-border divide-y divide-border">
                {events.map((ev) => (
                  <div key={ev.id} className="px-3 py-2 text-xs flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-foreground truncate">
                        {EVENT_LABEL[ev.event_name]}: {ev.leads?.nome ?? "Lead"}
                      </p>
                      {ev.detail && <p className="text-muted-foreground">{ev.detail}</p>}
                    </div>
                    <div className="text-right shrink-0">
                      <p className={STATUS_LABEL[ev.status].className}>{STATUS_LABEL[ev.status].text}</p>
                      <p className="text-muted-foreground">
                        {new Date(ev.sent_at ?? ev.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default MetaConversionsCard;
