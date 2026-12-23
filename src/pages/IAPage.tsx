import { useState, useEffect } from "react";
import {
  Bot, Save, FileUp, Copy, Trash2, Info, Loader2,
  Zap, MessageSquare, CheckCircle2, ChevronDown, HelpCircle, RotateCcw, X, Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useEffectiveUserId } from "@/hooks/useEffectiveUserId";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import { useAiStats } from "@/hooks/useAiStats";
import InboxTriggersConfig from "@/components/InboxTriggersConfig";
import { DEFAULT_AI_PROMPT } from "@/lib/aiDefaultPrompt";

interface AiConfig {
  id?: string;
  provider: string;
  model: string;
  api_key: string;
  temperature: number;
  max_tokens: number;
  system_prompt: string;
  knowledge_base: string;
  is_active: boolean;
  ai_trigger_enabled: boolean;
  ai_trigger_keywords: string[];
  ai_buffer_seconds: number;
  use_catalog: boolean;
  user_id?: string;
}

const HelpTooltip = ({ text }: { text: string }) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <HelpCircle className="w-3.5 h-3.5 text-muted-foreground cursor-help inline-block ml-1 flex-shrink-0" />
    </TooltipTrigger>
    <TooltipContent className="max-w-[230px]">
      <p className="text-xs leading-relaxed">{text}</p>
    </TooltipContent>
  </Tooltip>
);

interface AiFile {
  id: string;
  name: string;
  file_url: string;
  file_type: string;
  file_size_bytes: number | null;
  description: string | null;
  created_at: string | null;
}

const DEFAULT_PROMPT = DEFAULT_AI_PROMPT;

// A IA sempre usa a OpenAI com a chave da Avanzo guardada no servidor (nunca créditos da Lovable).
const AI_MODELS: { label: string; value: string; hint: string }[] = [
  { label: "GPT-6.2 Sol (recomendado)", value: "gpt-6.2-sol", hint: "Melhor equilíbrio entre qualidade e custo." },
  { label: "GPT-6.1 Terra", value: "gpt-6.1-terra", hint: "Metade do custo do Sol, um pouco menos caprichado." },
  { label: "GPT-6 Luna", value: "gpt-6-luna", hint: "O mais barato. Bom para respostas simples." },
  { label: "GPT-6.3 Astra", value: "gpt-6.3-astra", hint: "O mais caprichado e o mais caro (4x o Sol)." },
];
const DEFAULT_MODEL = AI_MODELS[0].value;

const formatFileSize = (bytes: number | null): string => {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const IAPage = () => {
  const effectiveUserId = useEffectiveUserId();
  const { isImpersonating } = useImpersonation();
  const { data: stats } = useAiStats();

  const [config, setConfig] = useState<AiConfig>({
    provider: "openai",
    model: DEFAULT_MODEL,
    api_key: "",
    temperature: 0.7,
    max_tokens: 1000,
    system_prompt: DEFAULT_PROMPT,
    knowledge_base: "",
    is_active: false,
    ai_trigger_enabled: true,
    ai_trigger_keywords: [],
    ai_buffer_seconds: 10,
    use_catalog: true,
  });
  const [keywordInput, setKeywordInput] = useState("");
  const [files, setFiles] = useState<AiFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [triagemDialogOpen, setTriagemDialogOpen] = useState(false);
  const [triagemCount, setTriagemCount] = useState(0);
  const [movingLeads, setMovingLeads] = useState(false);

  useEffect(() => {
    if (effectiveUserId) fetchData();
  }, [effectiveUserId]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const { data: cfg } = await supabase
        .from("ai_config")
        .select("*")
        .eq("user_id", effectiveUserId!)
        .maybeSingle();
      if (cfg) setConfig({
        ...(cfg as unknown as AiConfig),
        ai_trigger_enabled: cfg.ai_trigger_enabled ?? false,
        ai_trigger_keywords: cfg.ai_trigger_keywords ?? [],
        ai_buffer_seconds: cfg.ai_buffer_seconds ?? 0,
        use_catalog: cfg.use_catalog ?? true,
      });

      const { data: fls } = await supabase
        .from("ai_files")
        .select("*")
        .eq("user_id", effectiveUserId!)
        .order("created_at", { ascending: false });
      if (fls) setFiles(fls as AiFile[]);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const addKeyword = () => {
    const kw = keywordInput.trim();
    if (!kw) return;
    const exists = config.ai_trigger_keywords.some((k) => k.toLowerCase() === kw.toLowerCase());
    if (exists) { setKeywordInput(""); return; }
    setConfig((c) => ({ ...c, ai_trigger_keywords: [...c.ai_trigger_keywords, kw] }));
    setKeywordInput("");
  };

  const removeKeyword = (kw: string) => {
    setConfig((c) => ({ ...c, ai_trigger_keywords: c.ai_trigger_keywords.filter((k) => k !== kw) }));
  };

  const performSaveConfig = async () => {
    if (!effectiveUserId) return;
    setSaving(true);
    try {
      // Sempre OpenAI; a chave fica no servidor (OPENAI_API_KEY), nunca no navegador.
      const configToSave: Record<string, unknown> = { ...config, provider: "openai", api_key: config.api_key ?? "", user_id: effectiveUserId };
      if (configToSave.id && !String(configToSave.id).includes("-")) {
        delete configToSave.id;
      }
      const { error } = await supabase.from("ai_config").upsert(configToSave as any, { onConflict: "user_id" });
      if (error) toast.error("Erro ao salvar: " + error.message);
      else {
        toast.success("Configuração salva com sucesso!");
        await fetchData();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveConfig = async () => {
    if (!effectiveUserId) return;
    // If both AI modes will be off, check for leads stuck in "Triagem Feita"
    if (!config.is_active && !config.ai_trigger_enabled) {
      const { count } = await supabase
        .from("leads")
        .select("id", { count: "exact", head: true })
        .eq("user_id", effectiveUserId)
        .eq("status", "Triagem Feita")
        .is("deleted_at", null);
      if ((count ?? 0) > 0) {
        setTriagemCount(count ?? 0);
        setTriagemDialogOpen(true);
        return;
      }
    }
    await performSaveConfig();
  };

  const handleMoveAndSave = async () => {
    if (!effectiveUserId) return;
    setMovingLeads(true);
    try {
      const { data: leadsToMove, error: fetchErr } = await supabase
        .from("leads")
        .select("id")
        .eq("user_id", effectiveUserId)
        .eq("status", "Triagem Feita")
        .is("deleted_at", null);
      if (fetchErr) throw fetchErr;
      const ids = (leadsToMove ?? []).map((l) => l.id);
      if (ids.length > 0) {
        const { error: updErr } = await supabase
          .from("leads")
          .update({ status: "Contato Iniciado" })
          .in("id", ids);
        if (updErr) throw updErr;
        const historyRows = ids.map((leadId) => ({
          lead_id: leadId,
          user_id: effectiveUserId,
          field_name: "status",
          field_label: "Etapa",
          old_value: "Triagem Feita",
          new_value: "Contato Iniciado",
        }));
        await supabase.from("lead_history").insert(historyRows);
        toast.success(`${ids.length} ${ids.length === 1 ? "lead movido" : "leads movidos"} para Contato Iniciado.`);
      }
      setTriagemDialogOpen(false);
      await performSaveConfig();
    } catch (err: any) {
      toast.error("Erro ao mover leads: " + (err?.message || "tente novamente"));
    } finally {
      setMovingLeads(false);
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !effectiveUserId) return;

    const MAX_SIZE = 16 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      toast.error("Arquivo muito grande. Máximo: 16 MB.");
      return;
    }

    const fileExt = file.name.split(".").pop();
    const filePath = `${crypto.randomUUID()}.${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from("ai-files")
      .upload(filePath, file);

    if (uploadError) {
      toast.error("Erro no upload: " + uploadError.message);
      return;
    }

    const { data: { publicUrl } } = supabase.storage.from("ai-files").getPublicUrl(filePath);

    const { error: dbError } = await supabase.from("ai_files").insert({
      name: file.name,
      file_url: publicUrl,
      file_type: fileExt || "unknown",
      file_size_bytes: file.size,
      user_id: effectiveUserId,
    });

    if (dbError) toast.error("Erro ao salvar no banco: " + dbError.message);
    else {
      toast.success("Arquivo enviado!");
      fetchData();
    }
    e.target.value = "";
  };

  const handleSaveFileDescription = async (f: AiFile, value: string) => {
    const description = value.trim() || null;
    if ((f.description ?? null) === description) return;
    const { error } = await supabase.from("ai_files").update({ description }).eq("id", f.id);
    if (error) toast.error("Erro ao salvar a descrição: " + error.message);
    else {
      toast.success("Descrição salva.");
      setFiles((list) => list.map((x) => (x.id === f.id ? { ...x, description } : x)));
    }
  };

  const handleDeleteFile = async (f: AiFile) => {
    const pathFromUrl = new URL(f.file_url).pathname.split("/ai-files/").pop();
    if (pathFromUrl) {
      await supabase.storage.from("ai-files").remove([pathFromUrl]);
    }
    await supabase.from("ai_files").delete().eq("id", f.id);
    fetchData();
  };

  const promptLength = config.system_prompt?.length || 0;
  const selectedModel = AI_MODELS.find((m) => m.value === config.model);
  const selectedModelLabel = selectedModel?.label || config.model;

  if (isImpersonating) {
    return (
      <div className="max-w-xl mx-auto mt-10 rounded-xl border border-border bg-card p-6 text-center space-y-2">
        <Bot className="w-8 h-8 text-primary mx-auto" />
        <p className="font-medium">A IA de atendimento está em teste só na conta do administrador.</p>
        <p className="text-sm text-muted-foreground">Saia do modo cliente para configurar.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <TooltipProvider delayDuration={200}>
    <div className="space-y-6 pb-10">
      <div>
        <h1 className="text-3xl font-display font-bold text-foreground flex items-center gap-3">
          <Bot className="w-8 h-8 text-primary" />
          Inteligência Artificial
        </h1>
        <p className="text-muted-foreground mt-1">Atendimento automático no WhatsApp oficial para quem vem do anúncio.</p>
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Total de conversas", value: stats.total, icon: MessageSquare, color: "text-primary" },
            { label: "Hoje", value: stats.today, icon: Zap, color: "text-yellow-500" },
            { label: "IA ativa", value: stats.pending_ai, icon: Bot, color: "text-blue-400" },
            { label: "Encerradas", value: stats.closed, icon: CheckCircle2, color: "text-green-500" },
          ].map((s) => (
            <div key={s.label} className="bg-card border border-border rounded-xl p-4">
              <s.icon className={`w-5 h-5 mb-2 ${s.color}`} />
              <p className="text-2xl font-bold text-foreground">{s.value}</p>
              <p className="text-xs text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Provider config */}
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="text-lg">Funcionamento</CardTitle>
            <CardDescription>
              A IA usa a OpenAI com a chave da Avanzo, guardada no servidor. Não usa créditos da Lovable.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
              <div>
                <Label className="text-sm">IA ligada nesta conta</Label>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Desligue para parar todas as respostas automáticas na hora.
                </p>
              </div>
              <Switch
                checked={config.is_active}
                onCheckedChange={(v) => setConfig((c) => ({ ...c, is_active: v }))}
              />
            </div>

            {/* Model dropdown */}
            <div className="space-y-2">
              <div className="flex items-center">
                <Label>Modelo da OpenAI</Label>
                <HelpTooltip text="Modelos mais caprichados custam mais por resposta. O GPT-6.2 Sol é o recomendado para atendimento." />
              </div>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setModelOpen((v) => !v)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-md border border-border bg-background text-sm hover:bg-muted transition-colors"
                >
                  <span className="truncate">{selectedModelLabel}</span>
                  <ChevronDown className={`w-4 h-4 ml-2 flex-shrink-0 transition-transform ${modelOpen ? "rotate-180" : ""}`} />
                </button>
                {modelOpen && (
                  <div className="absolute z-20 top-full left-0 right-0 mt-1 bg-card border border-border rounded-md shadow-lg overflow-hidden">
                    {AI_MODELS.map((m) => (
                      <button
                        type="button"
                        key={m.value}
                        onClick={() => { setConfig((c) => ({ ...c, model: m.value })); setModelOpen(false); }}
                        className={`w-full text-left px-3 py-2.5 hover:bg-muted transition-colors ${config.model === m.value ? "bg-primary/5" : ""}`}
                      >
                        <span className={`block text-sm ${config.model === m.value ? "text-primary font-medium" : "text-foreground"}`}>{m.label}</span>
                        <span className="block text-[11px] text-muted-foreground">{m.hint}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {!selectedModel && (
                <p className="text-[11px] text-amber-500">
                  Modelo antigo salvo ({config.model}). Escolha um da lista e salve.
                </p>
              )}
            </div>

            <div className="rounded-lg bg-muted/40 border border-border p-3 space-y-1.5 text-[12px] text-muted-foreground">
              <p className="font-medium text-foreground text-xs">Regras fixas</p>
              <p>Responde só pelo WhatsApp oficial (API da Meta) conectado nesta conta.</p>
              <p>Grupos são sempre ignorados.</p>
              <p>Quando alguém da equipe responde a conversa, pelo CRM ou pelo celular, a IA para naquela conversa.</p>
            </div>

            {/* Buffer */}
            <div className="space-y-2">
              <div className="flex items-center">
                <Label>Buffer de resposta (segundos)</Label>
                <HelpTooltip text="Tempo que a IA espera antes de responder. Se o cliente mandar várias mensagens seguidas dentro desse tempo, a IA lê todas e responde uma vez só (evita respostas duplicadas/picotadas). Deixe 0 para responder na hora. Recomendado: 10 a 15 segundos." />
              </div>
              <Input
                type="number"
                value={config.ai_buffer_seconds}
                min={0}
                max={60}
                onChange={(e) => setConfig((c) => ({ ...c, ai_buffer_seconds: Math.max(0, Math.min(60, Number(e.target.value) || 0)) }))}
              />
              <p className="text-[11px] text-muted-foreground">
                {config.ai_buffer_seconds > 0
                  ? `A IA aguarda ${config.ai_buffer_seconds}s para juntar mensagens antes de responder.`
                  : "Resposta imediata (sem buffer)."}
              </p>
            </div>

            {/* Keyword trigger — start AI only when a message contains a keyword/phrase */}
            <div className="border-t border-border pt-4 space-y-3">
              <div className="flex items-center space-x-2">
                <Switch
                  checked={config.ai_trigger_enabled}
                  onCheckedChange={(v) => setConfig((c) => ({ ...c, ai_trigger_enabled: v }))}
                />
                <div className="flex items-center">
                  <Label>Só começar com a frase gatilho (recomendado)</Label>
                  <HelpTooltip text="A IA só assume a conversa quando a mensagem do cliente traz uma das frases abaixo, por exemplo a mensagem pronta do anúncio. Assim ela atende só quem veio do tráfego pago. Desligado, ela responde todas as conversas novas." />
                </div>
              </div>

              {!config.ai_trigger_enabled && (
                <p className="text-[11px] text-amber-500">
                  Sem frase gatilho, a IA responde todas as conversas novas deste número.
                </p>
              )}
              {config.ai_trigger_enabled && (
                <div className="space-y-3 pl-1">
                  <p className="text-xs text-muted-foreground">
                    A IA iniciará o atendimento se a mensagem contiver <strong>qualquer uma</strong> destas palavras ou frases:
                  </p>
                  <div className="flex gap-2">
                    <Input
                      value={keywordInput}
                      onChange={(e) => setKeywordInput(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addKeyword(); } }}
                      placeholder="Ex.: Olá! Vi o anúncio e quero um orçamento"
                      className="text-sm"
                    />
                    <Button type="button" onClick={addKeyword} variant="outline" size="icon" className="shrink-0">
                      <Plus className="w-4 h-4" />
                    </Button>
                  </div>
                  {config.ai_trigger_keywords.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {config.ai_trigger_keywords.map((kw) => (
                        <span
                          key={kw}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/30 text-xs font-medium"
                        >
                          {kw}
                          <button
                            type="button"
                            onClick={() => removeKeyword(kw)}
                            className="hover:text-destructive transition-colors"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-muted-foreground italic">Nenhuma palavra-chave adicionada ainda.</p>
                  )}
                </div>
              )}
            </div>

            <Button onClick={handleSaveConfig} disabled={saving} className="w-full bg-gradient-primary gap-2">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Salvar Configuração
            </Button>
          </CardContent>
        </Card>

        {/* Knowledge Base */}
        <Card className="bg-card border-border">
          <CardHeader>
            <div className="flex items-start gap-2">
              <div className="flex-1">
                <CardTitle className="text-lg">Banco de Informações</CardTitle>
                <CardDescription>O que a IA sabe sobre o negócio: atrações, valores, regiões e regras.</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* Photographer info textarea */}
            <div className="space-y-2">
              <div className="flex items-center">
                <Label>Sobre o negócio</Label>
                <HelpTooltip text="Descreva as atrações, como funcionam, valores, duração, regiões atendidas, deslocamento, condições de pagamento e diferenciais. A IA só usa o que estiver aqui e no catálogo." />
              </div>
              <Textarea
                value={config.knowledge_base}
                onChange={(e) => setConfig((c) => ({ ...c, knowledge_base: e.target.value }))}
                placeholder={`Ex.: Plataforma 360 com operador, 2 h a partir de R$ 1.200; hora adicional R$ 300. Atendemos Recife e região metropolitana sem taxa de deslocamento. Entrada de 30% e restante na semana do evento.`}
                className="min-h-[140px] text-sm resize-none"
              />
              <p className="text-[11px] text-muted-foreground">{config.knowledge_base?.length || 0} caracteres</p>
            </div>

            <div className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
              <div>
                <Label className="text-sm">Usar o catálogo do CRM</Label>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Desligado, a IA usa só os itens e valores escritos acima. Útil para simular o atendimento de outro negócio.
                </p>
              </div>
              <Switch
                checked={config.use_catalog}
                onCheckedChange={(v) => setConfig((c) => ({ ...c, use_catalog: v }))}
              />
            </div>

            <Button onClick={handleSaveConfig} disabled={saving} size="sm" className="bg-gradient-primary gap-2 w-full">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Salvar informações
            </Button>

            {/* Files section */}
            <div className="border-t border-border pt-4 space-y-3">
              <div className="flex items-center">
                <p className="text-sm font-medium text-foreground">Fotos, vídeos e arquivos da IA</p>
                <HelpTooltip text="A IA vê a lista de arquivos com a descrição de cada um e envia o certo na hora certa (ex.: foto da plataforma 360 quando o cliente perguntar como funciona). Escreva na descrição o que é e quando enviar. Máximo 16 MB por arquivo." />
              </div>
              <div className="flex items-center gap-2">
                <Input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,application/pdf" onChange={handleUploadFile} className="hidden" id="file-upload" />
                <Label
                  htmlFor="file-upload"
                  className="flex items-center gap-2 px-4 py-2 bg-muted rounded-md cursor-pointer hover:bg-muted/80 transition-colors w-full justify-center border border-dashed border-primary/30 text-sm"
                >
                  <FileUp className="w-4 h-4 text-primary" /> Adicionar foto, vídeo ou PDF
                </Label>
              </div>
              <div className="space-y-2 max-h-[260px] overflow-y-auto">
                {files.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-5 border border-dashed border-border rounded-lg">
                    Nenhum arquivo enviado ainda.
                  </p>
                ) : (
                  files.map((f) => (
                    <div key={f.id} className="flex items-center justify-between p-3 bg-muted/30 border border-border rounded-lg group">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">{f.name}</p>
                        <Input
                          defaultValue={f.description ?? ""}
                          placeholder="O que é e quando enviar (ex.: foto da plataforma 360 montada; enviar ao explicar a atração)"
                          className="h-7 text-xs mt-1"
                          onBlur={(e) => handleSaveFileDescription(f, e.target.value)}
                        />
                        <div className="flex items-center gap-3 mt-0.5">
                          <p className="text-[10px] text-muted-foreground font-mono">ID: {f.id.slice(0, 8)}…</p>
                          <p className="text-[10px] text-muted-foreground">{formatFileSize(f.file_size_bytes)}</p>
                          {f.created_at && (
                            <p className="text-[10px] text-muted-foreground">
                              {format(new Date(f.created_at), "dd/MM/yyyy", { locale: ptBR })}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Button
                          size="icon" variant="ghost" className="h-7 w-7"
                          onClick={() => {
                            navigator.clipboard.writeText(`[ENVIAR_ARQUIVO: ${f.id}]`);
                            toast.success("Comando copiado!");
                          }}
                        >
                          <Copy className="w-3 h-3" />
                        </Button>
                        <Button
                          size="icon" variant="ghost" className="h-7 w-7 text-destructive"
                          onClick={() => handleDeleteFile(f)}
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* System prompt */}
        <Card className="bg-card border-border lg:col-span-2">
          <CardHeader>
            <div className="flex items-start justify-between">
              <div>
                <CardTitle className="text-lg">Prompt do Sistema</CardTitle>
                <CardDescription>Defina a personalidade e as regras de atendimento.</CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs text-muted-foreground hover:text-foreground gap-1"
                  onClick={() => setConfig((c) => ({ ...c, system_prompt: DEFAULT_PROMPT }))}
                >
                  <RotateCcw className="w-3 h-3" /> Restaurar padrão
                </Button>
                <span className={`text-xs font-mono px-2 py-1 rounded-full border ${promptLength > 3000 ? "border-destructive/50 text-destructive bg-destructive/10" : "border-border text-muted-foreground"}`}>
                  {promptLength.toLocaleString()} chars
                </span>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <Textarea
              value={config.system_prompt}
              onChange={(e) => setConfig((c) => ({ ...c, system_prompt: e.target.value }))}
              className="min-h-[300px] font-sans text-sm"
            />
            <div className="bg-primary/5 border border-primary/10 rounded-lg p-3 flex gap-3 items-start">
              <Info className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
              <p className="text-xs text-muted-foreground">
                A IA já recebe o catálogo, os arquivos com descrição e a data de hoje. Ela usa{" "}
                <strong>[ENVIAR_ARQUIVO: id]</strong> para enviar um arquivo,{" "}
                <strong>[ENVIAR_FOTOS: id]</strong> para enviar as fotos de um item do catálogo e{" "}
                <strong>[MOVER_LEAD_ETAPA: TRIAGEM_FEITA]</strong> para mover o lead para Triagem Feita no Kanban.
              </p>
            </div>
            <Button onClick={handleSaveConfig} disabled={saving} className="bg-gradient-primary gap-2">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Salvar Prompt
            </Button>
          </CardContent>
        </Card>
      </div>

      <InboxTriggersConfig />
    </div>
    <AlertDialog open={triagemDialogOpen} onOpenChange={(o) => !movingLeads && setTriagemDialogOpen(o)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Mover leads da Triagem Feita?</AlertDialogTitle>
          <AlertDialogDescription>
            Você tem <strong>{triagemCount}</strong> {triagemCount === 1 ? "lead" : "leads"} em
            {" "}<strong>"Triagem Feita"</strong>. Como a IA será desativada, essa etapa deixará
            de aparecer no Kanban. Deseja mover {triagemCount === 1 ? "esse lead" : "esses leads"} para
            {" "}<strong>"Contato Iniciado"</strong>?
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={movingLeads}>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={(e) => { e.preventDefault(); handleMoveAndSave(); }} disabled={movingLeads}>
            {movingLeads ? "Movendo..." : "Mover e desativar"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </TooltipProvider>
  );
};

export default IAPage;
