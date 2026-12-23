import { useState } from "react";
import { BadgeCheck, CheckCircle, AlertCircle, Power, RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { isOfficialConfigured, runEmbeddedSignup } from "@/lib/whatsappOfficial";

type CloudInstance = { id: string; name: string; status: string | null; phone_number: string | null };

async function functionErrorMessage(error: unknown, fallback: string) {
  try {
    const ctx = (error as { context?: { json?: () => Promise<{ error?: string }> } } | null)?.context;
    const body = await ctx?.json?.();
    if (body?.error) return String(body.error);
  } catch { /* mantém o texto padrão */ }
  return fallback;
}

export default function WhatsAppOfficialCard({
  instances, ownerId, onChanged,
}: { instances: CloudInstance[]; ownerId: string | null; onChanged: () => void }) {
  const [connecting, setConnecting] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const ready = isOfficialConfigured();

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const signup = await runEmbeddedSignup();
      const { data, error } = await supabase.functions.invoke("whatsapp-cloud-connect", {
        body: { ...signup, user_id: ownerId },
      });
      if (error) throw new Error(await functionErrorMessage(error, "Não foi possível concluir a conexão."));
      if (data?.error) throw new Error(data.error);
      toast.success(`WhatsApp oficial conectado${data?.display_phone_number ? `: ${data.display_phone_number}` : ""}.`);
      onChanged();
    } catch (e) {
      toast.error((e as Error)?.message || "Não foi possível conectar.");
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async (inst: CloudInstance) => {
    setBusy(inst.id);
    try {
      const { data, error } = await supabase.functions.invoke("whatsapp-cloud-connect", {
        body: { action: "disconnect", instance_id: inst.id },
      });
      if (error) throw new Error(await functionErrorMessage(error, "Não foi possível desconectar."));
      if (data?.error) throw new Error(data.error);
      toast.success("WhatsApp oficial desconectado. As conversas continuam no CRM.");
      onChanged();
    } catch (e) {
      toast.error((e as Error)?.message || "Não foi possível desconectar.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card className="bg-card border-primary/30">
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          <BadgeCheck className="w-5 h-5 text-primary" /> WhatsApp oficial (API da Meta)
        </CardTitle>
        <CardDescription>
          Conecte o número pelo login da Meta e leia o QR Code no app WhatsApp Business. O número continua funcionando no app
          WhatsApp Business do celular, e as conversas dos dois lados aparecem no CRM.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {instances.length > 0 && (
          <div className="space-y-2">
            {instances.map((inst) => {
              const connected = inst.status === "connected";
              return (
                <div key={inst.id} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{inst.name}</p>
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      {connected
                        ? <><CheckCircle className="w-3 h-3 text-green-500" /> Conectado{inst.phone_number ? ` · +${inst.phone_number}` : ""}</>
                        : <><AlertCircle className="w-3 h-3 text-destructive" /> Desconectado</>}
                    </p>
                  </div>
                  {connected && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="outline" size="sm" className="gap-2" disabled={busy === inst.id}>
                          <Power className="w-4 h-4" /> Desconectar
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Desconectar o WhatsApp oficial?</AlertDialogTitle>
                          <AlertDialogDescription>
                            O CRM para de receber e enviar mensagens por este número. As conversas já salvas
                            continuam aqui, e o número segue funcionando no app do celular.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancelar</AlertDialogCancel>
                          <AlertDialogAction onClick={() => handleDisconnect(inst)}>Desconectar</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <Button onClick={handleConnect} disabled={!ready || connecting} className="gap-2">
            {connecting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            {connecting ? "Conectando..." : instances.some((i) => i.status !== "connected") ? "Reconectar número oficial" : "Conectar WhatsApp oficial"}
          </Button>
          {!ready && (
            <p className="text-xs text-muted-foreground">Aguardando a Meta liberar o cadastro para o CRM.</p>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Pela regra da Meta, mensagens livres só podem ser enviadas até 24 horas depois da última mensagem do cliente.
        </p>
      </CardContent>
    </Card>
  );
}
