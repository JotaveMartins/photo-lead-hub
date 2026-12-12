import { useEffect, useState } from "react";
import { Plus, Trash2, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import SearchSelect from "@/components/SearchSelect";
import { useInboxTriggers, useCreateInboxTrigger } from "@/hooks/useInbox";
import { supabase } from "@/integrations/supabase/client";
import {
  attributionForChannel,
  DEFAULT_TRIGGER_ORIGIN,
  isPaidTrafficChannel,
  LEAD_ORIGINS,
  PAID_TRAFFIC_SUBCHANNELS,
} from "@/lib/leadOrigins";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import type { Database } from "@/integrations/supabase/types";

type InboxTrigger = Database["public"]["Tables"]["inbox_triggers"]["Row"];

const channelOptions = LEAD_ORIGINS.map((origin) => ({ value: origin, label: origin }));
const subchannelOptions = PAID_TRAFFIC_SUBCHANNELS.map((subchannel) => ({ value: subchannel, label: subchannel }));

const ChannelSelect = ({ id, value, onChange, disabled }: { id: string; value: string; onChange: (value: string) => void; disabled?: boolean }) => (
  <SearchSelect
    id={id}
    value={value}
    onChange={onChange}
    options={channelOptions}
    placeholder="Selecione o canal"
    emptyLabel="Selecione o canal"
    disabled={disabled}
  />
);

const TriggerCampaignInput = ({ trigger, disabled, onSave }: { trigger: InboxTrigger; disabled: boolean; onSave: (campaign: string) => void }) => {
  const [campaign, setCampaign] = useState(trigger.campanha || "");
  useEffect(() => setCampaign(trigger.campanha || ""), [trigger.campanha]);
  const commit = () => {
    const next = campaign.trim();
    if (next !== (trigger.campanha || "")) onSave(next);
  };
  return (
    <Input
      aria-label={`Campanha da frase ${trigger.keyword}`}
      value={campaign}
      onChange={(event) => setCampaign(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
      placeholder="Nome da campanha"
      className="bg-muted/50 border-border"
      disabled={disabled}
    />
  );
};

const InboxTriggersConfig = () => {
  const [newKeyword, setNewKeyword] = useState("");
  const [newOrigem, setNewOrigem] = useState<string>(DEFAULT_TRIGGER_ORIGIN);
  const [newSubcanal, setNewSubcanal] = useState("");
  const [newCampanha, setNewCampanha] = useState("");
  const [pendingTriggerId, setPendingTriggerId] = useState<string | null>(null);
  const { data: triggers = [], isLoading } = useInboxTriggers();
  const createTrigger = useCreateInboxTrigger();
  const queryClient = useQueryClient();

  const handleNewChannel = (channel: string) => {
    setNewOrigem(channel);
    if (!isPaidTrafficChannel(channel)) {
      setNewSubcanal("");
      setNewCampanha("");
    }
  };

  const handleAddTrigger = async () => {
    if (!newKeyword.trim()) return;
    if (isPaidTrafficChannel(newOrigem) && !newSubcanal) {
      toast.error("Selecione Meta Ads ou Google Ads como subcanal.");
      return;
    }
    try {
      await createTrigger.mutateAsync({
        keyword: newKeyword.trim(),
        origem: newOrigem,
        ...attributionForChannel(newOrigem, newSubcanal, newCampanha),
      });
      setNewKeyword("");
      setNewOrigem(DEFAULT_TRIGGER_ORIGIN);
      setNewSubcanal("");
      setNewCampanha("");
    } catch {
      toast.error("Erro ao criar trigger.");
    }
  };

  const updateTrigger = async (id: string, updates: Partial<InboxTrigger>, successMessage: string) => {
    setPendingTriggerId(id);
    const { error } = await supabase.from("inbox_triggers").update(updates).eq("id", id);
    setPendingTriggerId(null);
    if (error) {
      toast.error("Erro ao atualizar o gatilho.");
      return false;
    }
    toast.success(successMessage);
    queryClient.invalidateQueries({ queryKey: ["inbox_triggers"] });
    return true;
  };

  const handleChangeOrigem = (trigger: InboxTrigger, origem: string) => {
    const currentChannel = trigger.origem || DEFAULT_TRIGGER_ORIGIN;
    updateTrigger(trigger.id, {
      origem,
      ...attributionForChannel(origem, origem === currentChannel ? trigger.subcanal : null, origem === currentChannel ? trigger.campanha : null),
    }, "Canal atualizado.");
  };

  const handleDeleteTrigger = async (id: string) => {
    setPendingTriggerId(id);
    const { error } = await supabase.from("inbox_triggers").delete().eq("id", id);
    setPendingTriggerId(null);
    if (error) {
      toast.error("Erro ao excluir trigger.");
    } else {
      toast.success("Trigger excluído.");
      queryClient.invalidateQueries({ queryKey: ["inbox_triggers"] });
    }
  };

  return (
    <Card className="bg-card border-border">
      <CardHeader>
        <div className="flex items-center gap-2 mb-1">
          <Zap className="w-5 h-5 text-primary" />
          <CardTitle>Triggers da Inbox</CardTitle>
        </div>
        <CardDescription>
          Configure frases que criam automaticamente um Lead no seu Pipeline quando recebidas via WhatsApp. Cada frase define o canal, o subcanal e a campanha do lead.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 items-end">
          <div className="space-y-1.5">
            <Label htmlFor="trigger-frase">Frase</Label>
            <Input
              id="trigger-frase"
              placeholder="Ex: orçamento, valor, disponibilidade..."
              value={newKeyword}
              onChange={(event) => setNewKeyword(event.target.value)}
              className="bg-muted/50 border-border"
              onKeyDown={(event) => { if (event.key === "Enter") handleAddTrigger(); }}
              disabled={createTrigger.isPending}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="trigger-origem">Canal</Label>
            <ChannelSelect id="trigger-origem" value={newOrigem} onChange={handleNewChannel} disabled={createTrigger.isPending} />
          </div>
          {isPaidTrafficChannel(newOrigem) && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="trigger-subcanal">Subcanal *</Label>
                <SearchSelect
                  id="trigger-subcanal"
                  value={newSubcanal}
                  onChange={setNewSubcanal}
                  options={subchannelOptions}
                  placeholder="Meta Ads ou Google Ads"
                  emptyLabel="Selecione o subcanal"
                  disabled={createTrigger.isPending}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="trigger-campanha">Campanha</Label>
                <Input
                  id="trigger-campanha"
                  value={newCampanha}
                  onChange={(event) => setNewCampanha(event.target.value)}
                  placeholder="Nome da campanha"
                  className="bg-muted/50 border-border"
                  disabled={createTrigger.isPending}
                />
              </div>
            </>
          )}
          <Button onClick={handleAddTrigger} disabled={!newKeyword.trim() || createTrigger.isPending}>
            <Plus className="w-4 h-4 mr-2" />
            {createTrigger.isPending ? "Adicionando..." : "Adicionar"}
          </Button>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-medium text-foreground">Frases ativas</h4>
          <div className="space-y-3">
            {isLoading ? (
              <p className="text-sm text-muted-foreground animate-pulse">Carregando...</p>
            ) : triggers.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center border border-dashed border-border rounded-lg">
                Nenhuma frase configurada.
              </p>
            ) : (
              triggers.map((trigger) => {
                const channel = trigger.origem || DEFAULT_TRIGGER_ORIGIN;
                const disabled = pendingTriggerId === trigger.id;
                return (
                  <div key={trigger.id} className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[minmax(180px,1fr)_170px_170px_minmax(180px,1fr)_auto] gap-3 items-end p-3 bg-muted/30 rounded-lg border border-border">
                    <div className="space-y-1.5 min-w-0">
                      <Label>Frase</Label>
                      <p className="h-10 flex items-center truncate text-sm font-medium text-foreground" title={trigger.keyword}>"{trigger.keyword}"</p>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`trigger-origem-${trigger.id}`}>Canal</Label>
                      <ChannelSelect
                        id={`trigger-origem-${trigger.id}`}
                        value={channel}
                        onChange={(value) => handleChangeOrigem(trigger, value)}
                        disabled={disabled}
                      />
                    </div>
                    {isPaidTrafficChannel(channel) && (
                      <>
                        <div className="space-y-1.5">
                          <Label htmlFor={`trigger-subcanal-${trigger.id}`}>Subcanal</Label>
                          <SearchSelect
                            id={`trigger-subcanal-${trigger.id}`}
                            value={trigger.subcanal || ""}
                            onChange={(value) => updateTrigger(trigger.id, { subcanal: value || null }, "Subcanal atualizado.")}
                            options={subchannelOptions}
                            placeholder="Selecione"
                            emptyLabel="Não informado"
                            disabled={disabled}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label>Campanha</Label>
                          <TriggerCampaignInput
                            trigger={trigger}
                            disabled={disabled}
                            onSave={(campanha) => updateTrigger(trigger.id, { campanha: campanha || null }, "Campanha atualizada.")}
                          />
                        </div>
                      </>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Excluir frase ${trigger.keyword}`}
                      className="h-10 w-10 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                      onClick={() => handleDeleteTrigger(trigger.id)}
                      disabled={disabled}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default InboxTriggersConfig;
