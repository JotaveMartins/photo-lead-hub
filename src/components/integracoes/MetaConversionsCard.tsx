import { useEffect, useState } from "react";
import { Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge, type StatusTone } from "@/components/ui/status-badge";
import { Switch } from "@/components/ui/switch";
import {
  useMetaConversionEvents,
  useMetaConversionSettings,
  useProcessMetaConversions,
  useSaveMetaConversionSettings,
  type MetaConversionEvent,
  type MetaConversionSettingsInput,
} from "@/hooks/useMetaConversions";

const STATUS: Record<MetaConversionEvent["status"], { text: string; tone: StatusTone }> = {
  pending: { text: "Na fila", tone: "warning" },
  sent: { text: "Enviada", tone: "success" },
  skipped: { text: "Não enviada", tone: "neutral" },
  error: { text: "Erro", tone: "danger" },
};

const EMPTY: MetaConversionSettingsInput = {
  enabled: false, dataset_id: "", page_id: "", waba_id: "", test_event_code: "",
};

const clean = (v: string | null) => (v ?? "").trim() || null;
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/**
 * Envio das vendas de anúncios de WhatsApp para a Meta (API de Conversões para mensagens comerciais).
 * Só o admin vê e altera, porque o envio usa o token da Avanzo.
 */
const MetaConversionsCard = () => {
  const { data: settings, isLoading, isError, refetch } = useMetaConversionSettings();
  const events = useMetaConversionEvents();
  const save = useSaveMetaConversionSettings();
  const processNow = useProcessMetaConversions();
  const [form, setForm] = useState<MetaConversionSettingsInput>(EMPTY);

  useEffect(() => {
    if (settings === undefined) return;
    setForm(settings
      ? {
        enabled: settings.enabled, dataset_id: settings.dataset_id, page_id: settings.page_id,
        waba_id: settings.waba_id, test_event_code: settings.test_event_code,
      }
      : EMPTY);
  }, [settings]);

  const set = <K extends keyof MetaConversionSettingsInput>(key: K, value: MetaConversionSettingsInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const missingDataset = form.enabled && !clean(form.dataset_id);
  const missingChannel = form.enabled && !clean(form.page_id) && !clean(form.waba_id);

  const handleSave = () => save.mutate({
    enabled: form.enabled,
    dataset_id: clean(form.dataset_id),
    page_id: clean(form.page_id),
    waba_id: clean(form.waba_id),
    test_event_code: clean(form.test_event_code),
  });

  return (
    <Card className="p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
            <Target className="w-5 h-5 text-primary" />
          </div>
          <div>
            <p className="font-semibold text-foreground text-sm">Meta: vendas para as campanhas</p>
            <p className="text-xs text-muted-foreground">
              Quando um lead de anúncio de WhatsApp vai para Fechado Ganho, o CRM avisa a Meta com o valor
            </p>
          </div>
        </div>
        {!isLoading && !isError && (
          <StatusBadge tone={settings?.enabled ? "success" : "neutral"} className="shrink-0">
            {settings?.enabled ? "Ligado" : "Desligado"}
          </StatusBadge>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : isError ? (
        <ErrorState compact title="Não foi possível carregar a configuração" onRetry={() => refetch()} />
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
            <div>
              <Label htmlFor="meta-enabled" className="text-sm font-medium">Enviar vendas para a Meta</Label>
              <p className="text-xs text-muted-foreground">Visível e editável só pelo administrador</p>
            </div>
            <Switch id="meta-enabled" checked={form.enabled} onCheckedChange={(v) => set("enabled", v)} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="meta-dataset">ID do conjunto de dados{form.enabled ? " *" : ""}</Label>
              <Input id="meta-dataset" value={form.dataset_id ?? ""} onChange={(e) => set("dataset_id", e.target.value)}
                placeholder="Gerenciador de Eventos > Fontes de dados" />
              {missingDataset && <p role="alert" className="text-xs text-destructive">Preencha o ID do conjunto de dados.</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="meta-page">ID da página do Facebook</Label>
              <Input id="meta-page" value={form.page_id ?? ""} onChange={(e) => set("page_id", e.target.value)}
                placeholder="Página que roda os anúncios" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="meta-waba">ID da conta do WhatsApp Business</Label>
              <Input id="meta-waba" value={form.waba_id ?? ""} onChange={(e) => set("waba_id", e.target.value)}
                placeholder="Só para número oficial" />
            </div>
            {missingChannel && (
              <p role="alert" className="text-xs text-destructive sm:col-span-2">
                Preencha a página do Facebook ou a conta do WhatsApp Business.
              </p>
            )}
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="meta-test">Código de teste (opcional)</Label>
              <Input id="meta-test" value={form.test_event_code ?? ""} onChange={(e) => set("test_event_code", e.target.value)}
                placeholder="TEST12345" />
              <p className="text-xs text-muted-foreground">
                Com o código preenchido, as vendas vão para a aba Testar eventos da Meta. Apague depois do teste.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={processNow.isPending || !settings?.enabled}
              onClick={() => processNow.mutate()}>
              {processNow.isPending ? "Enviando..." : "Enviar fila agora"}
            </Button>
            <Button type="button" disabled={save.isPending || missingDataset || missingChannel} onClick={handleSave}>
              {save.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">Últimas vendas</p>
            {events.isLoading ? (
              <Skeleton className="h-14 w-full" />
            ) : events.isError ? (
              <ErrorState compact title="Não foi possível carregar as vendas" onRetry={() => events.refetch()} />
            ) : !events.data?.length ? (
              <EmptyState icon={Target} className="py-6" title="Nenhuma venda ainda"
                description="As vendas de leads que vieram de anúncio de WhatsApp aparecem aqui." />
            ) : (
              <ul className="rounded-lg border border-border divide-y divide-border">
                {events.data.map((ev) => (
                  <li key={ev.id} className="px-3 py-2 text-sm flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-foreground truncate">{ev.leads?.nome ?? "Lead"}</p>
                      {ev.value ? <p className="text-xs text-muted-foreground">{brl(Number(ev.value))}</p> : null}
                      {ev.detail && <p className="text-xs text-muted-foreground">{ev.detail}</p>}
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <StatusBadge tone={STATUS[ev.status].tone}>{STATUS[ev.status].text}</StatusBadge>
                      <p className="text-xs text-muted-foreground">
                        {new Date(ev.sent_at ?? ev.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Card>
  );
};

export default MetaConversionsCard;
