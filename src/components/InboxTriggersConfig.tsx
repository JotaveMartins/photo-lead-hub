import { useState } from "react";
import { Plus, Trash2, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useInboxTriggers, useCreateInboxTrigger } from "@/hooks/useInbox";
import { supabase } from "@/integrations/supabase/client";
import { DEFAULT_TRIGGER_ORIGIN, LEAD_ORIGINS } from "@/lib/leadOrigins";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";

const OriginSelect = ({ id, value, onChange, label }: { id: string; value: string; onChange: (v: string) => void; label: string }) => (
  <Select value={value} onValueChange={onChange}>
    <SelectTrigger id={id} aria-label={label} className="bg-muted/50 border-border">
      <SelectValue placeholder="Origem" />
    </SelectTrigger>
    <SelectContent>
      {LEAD_ORIGINS.map((o) => (
        <SelectItem key={o} value={o}>{o}</SelectItem>
      ))}
    </SelectContent>
  </Select>
);

const InboxTriggersConfig = () => {
  const [newKeyword, setNewKeyword] = useState("");
  const [newOrigem, setNewOrigem] = useState<string>(DEFAULT_TRIGGER_ORIGIN);
  const { data: triggers = [], isLoading } = useInboxTriggers();
  const createTrigger = useCreateInboxTrigger();
  const queryClient = useQueryClient();

  const handleAddTrigger = async () => {
    if (!newKeyword.trim()) return;
    try {
      await createTrigger.mutateAsync({ keyword: newKeyword.trim(), origem: newOrigem });
      setNewKeyword("");
      setNewOrigem(DEFAULT_TRIGGER_ORIGIN);
    } catch {
      toast.error("Erro ao criar trigger.");
    }
  };

  const handleChangeOrigem = async (id: string, origem: string) => {
    const { error } = await supabase.from("inbox_triggers").update({ origem }).eq("id", id);
    if (error) {
      toast.error("Erro ao alterar a origem.");
    } else {
      toast.success("Origem atualizada.");
      queryClient.invalidateQueries({ queryKey: ["inbox_triggers"] });
    }
  };

  const handleDeleteTrigger = async (id: string) => {
    const { error } = await supabase.from('inbox_triggers').delete().eq('id', id);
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
          Configure frases que criam automaticamente um Lead no seu Pipeline quando recebidas via WhatsApp. Cada frase define a origem do lead.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_200px_auto] gap-2 items-end">
          <div className="space-y-1.5">
            <Label htmlFor="trigger-frase">Frase</Label>
            <Input
              id="trigger-frase"
              placeholder="Ex: orçamento, valor, disponibilidade..."
              value={newKeyword}
              onChange={(e) => setNewKeyword(e.target.value)}
              className="bg-muted/50 border-border"
              onKeyDown={(e) => e.key === 'Enter' && handleAddTrigger()}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="trigger-origem">Origem</Label>
            <OriginSelect id="trigger-origem" label="Origem do lead criado por esta frase" value={newOrigem} onChange={setNewOrigem} />
          </div>
          <Button onClick={handleAddTrigger} disabled={!newKeyword.trim() || createTrigger.isPending}>
            <Plus className="w-4 h-4 mr-2" />
            Adicionar
          </Button>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-medium text-foreground">Frases ativas</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {isLoading ? (
              <p className="text-sm text-muted-foreground animate-pulse">Carregando...</p>
            ) : triggers.length === 0 ? (
              <p className="text-sm text-muted-foreground col-span-full py-4 text-center border border-dashed border-border rounded-lg">
                Nenhuma frase configurada.
              </p>
            ) : (
              triggers.map((trigger) => (
                <div
                  key={trigger.id}
                  className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg border border-border group hover:border-primary/50 transition-colors"
                >
                  <span className="flex-1 min-w-0 truncate text-sm font-medium text-foreground">"{trigger.keyword}"</span>
                  <div className="w-40 shrink-0">
                    <OriginSelect
                      id={`trigger-origem-${trigger.id}`}
                      label={`Origem da frase ${trigger.keyword}`}
                      value={trigger.origem || DEFAULT_TRIGGER_ORIGIN}
                      onChange={(v) => handleChangeOrigem(trigger.id, v)}
                    />
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Excluir frase ${trigger.keyword}`}
                    className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                    onClick={() => handleDeleteTrigger(trigger.id)}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default InboxTriggersConfig;
