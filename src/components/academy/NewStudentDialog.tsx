import { FormEvent, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { useAdminUsers } from "@/hooks/useAdminUsers";
import { useManageAccountAccess } from "@/hooks/useAccountAccess";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormActions } from "@/components/ui/form-actions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import DatePickerField from "@/components/DatePickerField";
import { AcademyModule, MODULES, academyDb } from "./shared";

const ACADEMY_URL = "https://crm.avanzodigital.com.br/academy";

type Account = { id: string; email: string; password: string };

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (userId: string) => void;
}

/** Cadastra um aluno só da Academy (ex.: consultoria pontual): conta nova, sem acesso ao CRM. */
export default function NewStudentDialog({ open, onOpenChange, onCreated }: Props) {
  const client = useQueryClient();
  const { createUser } = useAdminUsers();
  const access = useManageAccountAccess();
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [mods, setMods] = useState<AcademyModule[]>(MODULES.map((m) => m.id));
  const [start, setStart] = useState("");
  // Conta já criada: se a liberação falhar, a nova tentativa continua daqui, sem criar de novo.
  const [account, setAccount] = useState<Account | null>(null);

  const save = useMutation({
    mutationFn: async () => {
      let current = account;
      if (!current) {
        const created = await createUser.mutateAsync({ nome: nome.trim(), email: email.trim() });
        current = { id: created.user.id, email: created.user.email, password: created.password };
        setAccount(current);
      }
      await access.mutateAsync({ userId: current.id, action: "grant_academy", note: "Aluno cadastrado pela Academy" });
      const { error } = await academyDb
        .from("academy_students")
        .upsert({ user_id: current.id, modules: mods, project_start: start || null });
      if (error) throw error;
      return current;
    },
    onSuccess: (created) => {
      toast.success("Aluno cadastrado");
      void client.invalidateQueries({ queryKey: ["academy"] });
      onCreated(created.id);
    },
  });

  function close() {
    if (save.isPending) return;
    setNome("");
    setEmail("");
    setMods(MODULES.map((m) => m.id));
    setStart("");
    setAccount(null);
    save.reset();
    onOpenChange(false);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  async function copy() {
    if (!account) return;
    try {
      await navigator.clipboard.writeText(
        `Seu acesso à Avanzo Academy:\n${ACADEMY_URL}\nE-mail: ${account.email}\nSenha: ${account.password}`,
      );
      toast.success("Acesso copiado");
    } catch {
      toast.error("Não foi possível copiar. Selecione os dados e copie manualmente.");
    }
  }

  const done = save.isSuccess && account;
  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{done ? "Aluno cadastrado" : "Novo aluno"}</DialogTitle>
          <DialogDescription>
            {done
              ? "Copie o acesso abaixo e envie ao aluno."
              : "Para quem não é cliente do CRM. O aluno entra na Academy e vê as telas do CRM com cadeado."}
          </DialogDescription>
        </DialogHeader>
        {done ? (
          <div className="space-y-4">
            <dl className="space-y-3 rounded-lg border border-border bg-muted p-4 text-sm">
              {[
                ["Link", ACADEMY_URL],
                ["E-mail", account.email],
                ["Senha", account.password],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="break-all font-medium">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="outline" onClick={close}>
                Fechar
              </Button>
              <Button onClick={copy}>
                <Copy className="h-4 w-4" /> Copiar acesso
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="student-name">Nome *</Label>
              <Input
                id="student-name"
                required
                pattern=".*\S.*"
                maxLength={255}
                value={nome}
                disabled={!!account}
                onChange={(e) => setNome(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="student-email">E-mail *</Label>
              <Input
                id="student-email"
                type="email"
                required
                value={email}
                disabled={!!account}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Áreas liberadas</Label>
              {MODULES.map((m) => (
                <label key={m.id} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={mods.includes(m.id)}
                    onCheckedChange={(v) =>
                      setMods((cur) => (v === true ? [...new Set([...cur, m.id])] : cur.filter((x) => x !== m.id)))
                    }
                  />
                  {m.name}
                </label>
              ))}
            </div>
            <div className="space-y-2">
              <Label>Início do projeto</Label>
              <DatePickerField value={start} onChange={setStart} />
            </div>
            {save.isError && (
              <p role="alert" className="text-xs text-destructive">
                {account
                  ? "A conta foi criada, mas a liberação da Academy não terminou, e por enquanto ela está como teste grátis do CRM. Tente de novo ou ajuste em Clientes, na aba Acessos e testes."
                  : save.error.message}
              </p>
            )}
            <FormActions
              onCancel={close}
              loading={save.isPending}
              submitLabel={account ? "Tentar de novo" : "Cadastrar aluno"}
            />
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
