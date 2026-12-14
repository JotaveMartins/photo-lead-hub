import { useEffect, useMemo, useState, FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Circle,
  FileText,
  GraduationCap,
  Lock,
  Pencil,
  PlayCircle,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { addDays, format, isBefore, startOfDay } from "date-fns";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useAuth } from "@/contexts/AuthContext";
import { useAccountAccess, useAdminAccountAccess } from "@/hooks/useAccountAccess";
import { supabase as db } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormActions } from "@/components/ui/form-actions";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import SearchSelect from "@/components/SearchSelect";
import DatePickerField from "@/components/DatePickerField";
import DashboardLayout, { DASHBOARD_ROUTES } from "@/components/DashboardLayout";
import { cn, parseLocalDate } from "@/lib/utils";
import { toVideoEmbed, VIDEO_PROVIDER_LABEL } from "@/lib/videoEmbed";

type AcademyModule = "crm" | "growth" | "comercial";
const MODULES: Array<{ id: AcademyModule; name: string; description: string }> = [
  { id: "crm", name: "CRM", description: "Domine cada tela do CRM no dia a dia." },
  { id: "growth", name: "Growth", description: "Estratégias de aquisição e crescimento." },
  { id: "comercial", name: "Comercial Assertivo", description: "Processo de vendas que converte." },
];
const moduleName = (id: AcademyModule) => MODULES.find((m) => m.id === id)?.name ?? id;

export type Lesson = {
  id: string;
  module: AcademyModule;
  title: string;
  description: string | null;
  section: string | null;
  track: string;
  position: number;
  due_days: number | null;
  video_url: string | null;
  pdf: string | null;
};

// A migração ainda não está nos tipos gerados da produção. Mantemos o contrato local até a promoção.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const academyDb = db as unknown as SupabaseClient<any>;
const bucket = () => db.storage.from("academy");
const MISSING_SCHEMA = ["PGRST202", "PGRST205", "42P01", "42883"];

async function read<T>(request: PromiseLike<{ data: T | null; error: unknown }>) {
  const { data, error } = await request;
  if (error || data === null) throw error || new Error("Sem dados");
  return data;
}

function useSave() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (action: () => PromiseLike<{ error: unknown }>) => {
      const { error } = await action();
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ["academy"] }),
    onError: () => toast.error("Não foi possível salvar. Confira os dados e suas permissões."),
  });
}

const dueDate = (start: string | null | undefined, days: number | null) =>
  start && days !== null ? addDays(parseLocalDate(start), days) : null;

export default function Academy() {
  const { user, loading, signIn, signOut } = useAuth();
  const access = useAccountAccess();
  const login = useMutation({
    mutationFn: async (form: FormData) => {
      const { error } = await signIn(String(form.get("email")), String(form.get("password")));
      if (error) throw error;
    },
  });
  if (loading || (user && access.isLoading)) {
    return <p className="py-20 text-center text-muted-foreground">Carregando...</p>;
  }
  if (user && access.data?.allowed) {
    return (
      <DashboardLayout>
        <section className="relative mx-auto max-w-7xl space-y-6">
          <Catalog key={user.id} uid={user.id} />
        </section>
      </DashboardLayout>
    );
  }
  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-10">
      <header className="flex items-center gap-3">
        <GraduationCap className="text-primary" size={32} />
        <h1 className="mr-auto font-display text-2xl font-bold">Avanzo Academy</h1>
        {user && (
          <Button variant="outline" onClick={() => signOut()}>
            Sair
          </Button>
        )}
      </header>
      {user ? (
        <Catalog key={user.id} uid={user.id} standalone />
      ) : (
        <form
          className="mx-auto max-w-sm space-y-4 rounded-xl border border-border bg-card p-6"
          onSubmit={(e) => {
            e.preventDefault();
            login.mutate(new FormData(e.currentTarget));
          }}
        >
          <h2 className="font-semibold">Entrar na Academy</h2>
          <div className="space-y-1.5">
            <Label htmlFor="academy-email">E-mail</Label>
            <Input id="academy-email" name="email" type="email" required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="academy-password">Senha</Label>
            <Input id="academy-password" name="password" type="password" required />
          </div>
          {login.isError && (
            <p role="alert" className="text-sm text-destructive">
              Falha ao entrar. Confira seu e-mail e senha.
            </p>
          )}
          <Button className="w-full" disabled={login.isPending}>
            Entrar
          </Button>
        </form>
      )}
    </main>
  );
}

function Catalog({ uid, standalone = false }: { uid: string; standalone?: boolean }) {
  const [params, setParams] = useSearchParams();
  const section = params.get("secao");
  const account = useAccountAccess();
  const isAdmin = account.data?.status === "admin";
  const [chosen, choose] = useState<AcademyModule | "">("");
  const [selectedId, select] = useState<string | null>(null);
  const [tab, setTab] = useState<"aulas" | "admin">("aulas");
  const options = { refetchInterval: 60_000, gcTime: 0, retry: false } as const;
  const key = ["academy", uid, account.data?.status];

  const permissions = useQuery({
    ...options,
    queryKey: [...key, "modules"],
    queryFn: () => read<AcademyModule[]>(academyDb.rpc("academy_modules")),
  });
  const catalog = useQuery({
    ...options,
    queryKey: [...key, "lessons"],
    queryFn: () =>
      read<Lesson[]>(
        academyDb.from("academy_lessons").select("*").order("track").order("position").order("title"),
      ),
  });
  const progress = useQuery({
    ...options,
    queryKey: [...key, "progress"],
    queryFn: () => read<Array<{ lesson_id: string }>>(academyDb.from("academy_progress").select("lesson_id")),
  });
  const project = useQuery({
    ...options,
    queryKey: [...key, "project"],
    queryFn: () =>
      read<Array<{ project_start: string | null }>>(
        academyDb.from("academy_students").select("project_start").eq("user_id", uid),
      ),
  });

  const allowed = permissions.isError ? [] : (permissions.data ?? []);
  const lessons = useMemo(() => catalog.data ?? [], [catalog.data]);
  const done = useMemo(() => new Set(progress.data?.map((p) => p.lesson_id)), [progress.data]);
  const start = project.data?.[0]?.project_start;
  const failed = [permissions, catalog, progress, project].filter((q) => q.isError);
  const unavailable = permissions.isError || catalog.isError;
  const missingSchema = failed.some((q) =>
    MISSING_SCHEMA.includes((q.error as { code?: string })?.code ?? ""),
  );
  const ready = !unavailable && !!permissions.data && !!catalog.data;
  const hasProgress = !!progress.data && !progress.isError;
  const current = chosen && allowed.includes(chosen) ? chosen : allowed[0];
  const visible = useMemo(
    () =>
      lessons.filter(
        (l) => allowed.includes(l.module) && (section ? l.section === section : l.module === current),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lessons, allowed.join(","), section, current],
  );
  const completed = visible.filter((l) => done.has(l.id)).length;
  const selected =
    visible.find((l) => l.id === selectedId) ?? visible.find((l) => !done.has(l.id)) ?? visible[0];

  useEffect(() => {
    select(null);
  }, [section, current]);

  const backTo = section ? DASHBOARD_ROUTES[section] : null;

  return (
    <>
      <PageHeader
        title="Avanzo Academy"
        description="Trilhas de aulas para tirar o máximo do CRM e da assessoria."
        secondaryActions={
          backTo && !standalone ? (
            <Button variant="outline" asChild>
              <Link to={backTo}>Voltar ao CRM</Link>
            </Button>
          ) : undefined
        }
      />

      {failed.length > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-5"
        >
          <div>
            <h2 className="font-semibold">
              {missingSchema
                ? "Configuração da Academy pendente"
                : unavailable
                  ? "Não foi possível consultar o catálogo"
                  : "Alguns dados estão indisponíveis"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {missingSchema
                ? "O banco deste ambiente ainda não disponibilizou todos os recursos da Academy. Avise o administrador."
                : unavailable
                  ? "Confira a conexão e tente novamente."
                  : [progress.isError && "Progresso indisponível.", project.isError && "Data de início indisponível."]
                      .filter(Boolean)
                      .join(" ")}
            </p>
          </div>
          <Button variant="outline" onClick={() => failed.forEach((q) => void q.refetch())}>
            Tentar novamente
          </Button>
        </div>
      )}

      <Tabs value={ready && isAdmin ? tab : "aulas"} onValueChange={(v) => setTab(v as "aulas" | "admin")}>
        {ready && isAdmin && (
          <TabsList>
            <TabsTrigger value="aulas">Aulas</TabsTrigger>
            <TabsTrigger value="admin">Administrar</TabsTrigger>
          </TabsList>
        )}
        <TabsContent value="aulas" className="mt-4 space-y-6">
          <nav className="grid gap-3 sm:grid-cols-3">
            {MODULES.map((m) => {
              const open = allowed.includes(m.id);
              const ofModule = lessons.filter((l) => l.module === m.id);
              const doneOf = ofModule.filter((l) => done.has(l.id)).length;
              const active = !section && current === m.id;
              return (
                <button
                  key={m.id}
                  disabled={!ready || !open}
                  className={cn(
                    "rounded-xl border border-border bg-card p-5 text-left transition-colors",
                    "enabled:hover:border-primary/60 disabled:cursor-not-allowed disabled:opacity-60",
                    active && "border-primary bg-primary/5",
                  )}
                  onClick={() => {
                    choose(m.id);
                    setParams({});
                  }}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-display text-base font-semibold">{m.name}</span>
                    {!open && <Lock className="h-4 w-4 text-muted-foreground" />}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">{m.description}</span>
                  <span className="mt-3 block text-sm">
                    {!permissions.data || permissions.isError ? (
                      <span className="text-muted-foreground">
                        {permissions.isError ? "Acesso indisponível" : "Verificando acesso..."}
                      </span>
                    ) : !open ? (
                      <span className="text-muted-foreground">Bloqueado</span>
                    ) : catalog.data ? (
                      <>
                        <span className="text-primary">
                          {ofModule.length} {ofModule.length === 1 ? "aula" : "aulas"}
                        </span>
                        {hasProgress && ofModule.length > 0 && (
                          <Progress className="mt-2 h-1.5" value={(doneOf / ofModule.length) * 100} />
                        )}
                      </>
                    ) : (
                      <span className="text-primary">Liberado</span>
                    )}
                  </span>
                </button>
              );
            })}
          </nav>

          {section && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge variant="secondary">Aulas da seção · {section}</Badge>
              <Button variant="link" className="h-auto p-0" onClick={() => setParams({})}>
                Todos os módulos
              </Button>
            </div>
          )}

          {unavailable ? null : !ready ? (
            <p className="text-sm text-muted-foreground">Carregando aulas...</p>
          ) : !visible.length || !selected ? (
            <EmptyState
              icon={BookOpen}
              title={allowed.length ? "Nenhuma aula disponível nesta seleção" : "Nenhum módulo liberado para esta conta"}
              description={
                allowed.length
                  ? "Novas aulas aparecem aqui assim que forem publicadas."
                  : "Fale com a equipe Avanzo para liberar os módulos do seu plano."
              }
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
              <LessonPlayer
                lesson={selected}
                start={start}
                done={hasProgress ? done.has(selected.id) : undefined}
                uid={uid}
                onNext={() => {
                  const i = visible.findIndex((l) => l.id === selected.id);
                  const next = visible.slice(i + 1).find((l) => !done.has(l.id)) ?? visible[i + 1];
                  if (next) select(next.id);
                }}
              />
              <aside className="space-y-4 rounded-xl border border-border bg-card p-4 lg:sticky lg:top-6 lg:self-start">
                {hasProgress && (
                  <div className="space-y-2">
                    <p className="text-sm font-medium">
                      {completed} de {visible.length} aulas concluídas
                    </p>
                    <Progress value={(completed / visible.length) * 100} className="h-2" />
                  </div>
                )}
                <ol className="max-h-[60vh] space-y-1 overflow-y-auto pr-1">
                  {visible.map((lesson, i) => {
                    const isDone = done.has(lesson.id);
                    const due = dueDate(start, lesson.due_days);
                    const late = !isDone && due && isBefore(due, startOfDay(new Date()));
                    return (
                      <li key={lesson.id}>
                        {visible[i - 1]?.track !== lesson.track && (
                          <h2 className="px-2 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground first:pt-0">
                            {lesson.track}
                          </h2>
                        )}
                        <button
                          onClick={() => select(lesson.id)}
                          className={cn(
                            "flex w-full items-start gap-2.5 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-muted",
                            selected.id === lesson.id && "bg-primary/10",
                          )}
                        >
                          {isDone ? (
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-label="Concluída" />
                          ) : (
                            <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block">{lesson.title}</span>
                            {late && <span className="text-xs text-destructive">Atrasada</span>}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </aside>
            </div>
          )}
        </TabsContent>
        {ready && isAdmin && (
          <TabsContent value="admin" className="mt-4">
            <Administration lessons={lessons} />
          </TabsContent>
        )}
      </Tabs>
    </>
  );
}

function LessonPlayer({
  lesson: l,
  start,
  done,
  uid,
  onNext,
}: {
  lesson: Lesson;
  start?: string | null;
  done?: boolean;
  uid: string;
  onNext: () => void;
}) {
  const save = useSave();
  const embed = toVideoEmbed(l.video_url);
  const due = dueDate(start, l.due_days);
  const late = done === false && due && isBefore(due, startOfDay(new Date()));
  const pdf = useMutation({
    mutationFn: async () => (await read(bucket().createSignedUrl(l.pdf!, 3600))).signedUrl,
    onSuccess: (url) => window.open(url, "_blank", "noopener,noreferrer"),
    onError: () => toast.error("Não foi possível abrir o material."),
  });

  return (
    <article className="space-y-4" key={`${uid}-${l.id}`}>
      {embed ? (
        <div className="relative aspect-video overflow-hidden rounded-xl border border-border bg-black">
          <iframe
            title={l.title}
            src={embed.src}
            className="absolute inset-0 h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      ) : (
        <div className="flex aspect-video items-center justify-center rounded-xl border border-dashed border-border bg-muted/40 text-sm text-muted-foreground">
          {l.video_url ? "Link de vídeo não reconhecido." : "Esta aula tem apenas material em PDF."}
        </div>
      )}
      <div className="space-y-2">
        <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>
            {moduleName(l.module)} · {l.track}
          </span>
          {l.due_days !== null &&
            (due ? (
              <Badge variant={late ? "destructive" : "outline"}>Prazo {format(due, "dd/MM/yyyy")}</Badge>
            ) : (
              <Badge variant="outline">{l.due_days} dias após o início do projeto</Badge>
            ))}
        </p>
        <h2 className="font-display text-xl font-semibold">{l.title}</h2>
        {l.description && (
          <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{l.description}</p>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button
          disabled={save.isPending || done === undefined}
          variant={done ? "outline" : "default"}
          onClick={() =>
            save.mutate(
              () =>
                done
                  ? academyDb.from("academy_progress").delete().eq("lesson_id", l.id)
                  : academyDb.from("academy_progress").insert({ lesson_id: l.id }),
              { onSuccess: () => !done && onNext() },
            )
          }
        >
          {done === undefined ? (
            "Progresso indisponível"
          ) : done ? (
            "Concluída · Desfazer"
          ) : (
            <>
              Marcar como concluída <ChevronRight className="h-4 w-4" />
            </>
          )}
        </Button>
        {l.pdf && (
          <Button variant="outline" disabled={pdf.isPending} onClick={() => pdf.mutate()}>
            <FileText className="h-4 w-4" /> Abrir material em PDF
          </Button>
        )}
      </div>
    </article>
  );
}

function Administration({ lessons }: { lessons: Lesson[] }) {
  const [editing, edit] = useState<Lesson | "new" | null>(null);
  const [removing, remove] = useState<Lesson | null>(null);
  const save = useSave();

  return (
    <Tabs defaultValue="aulas">
      <TabsList>
        <TabsTrigger value="aulas">
          <PlayCircle className="mr-1.5 h-4 w-4" /> Aulas
        </TabsTrigger>
        <TabsTrigger value="alunos">
          <Users className="mr-1.5 h-4 w-4" /> Alunos
        </TabsTrigger>
      </TabsList>
      <TabsContent value="aulas" className="mt-4 space-y-4">
        <div className="flex justify-end">
          <Button onClick={() => edit("new")}>
            <Plus className="h-4 w-4" /> Nova aula
          </Button>
        </div>
        {!lessons.length ? (
          <EmptyState icon={BookOpen} title="Nenhuma aula publicada" description="Cadastre a primeira aula com o link do vídeo." />
        ) : (
          MODULES.map((m) => {
            const ofModule = lessons.filter((l) => l.module === m.id);
            if (!ofModule.length) return null;
            return (
              <section key={m.id} className="rounded-xl border border-border bg-card">
                <h3 className="border-b border-border px-4 py-3 font-semibold">{m.name}</h3>
                <ul className="divide-y divide-border">
                  {ofModule.map((l) => (
                    <li key={l.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                      <span className="w-10 text-muted-foreground">#{l.position}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{l.title}</span>
                        <span className="text-xs text-muted-foreground">
                          {l.track}
                          {l.section ? ` · seção ${l.section}` : ""}
                          {l.video_url ? ` · ${toVideoEmbed(l.video_url) ? VIDEO_PROVIDER_LABEL[toVideoEmbed(l.video_url)!.provider] : "link inválido"}` : ""}
                          {l.pdf ? " · PDF" : ""}
                        </span>
                      </span>
                      <Button size="sm" variant="ghost" onClick={() => edit(l)} aria-label={`Editar ${l.title}`}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => remove(l)} aria-label={`Excluir ${l.title}`}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })
        )}
      </TabsContent>
      <TabsContent value="alunos" className="mt-4">
        <Students />
      </TabsContent>

      <Dialog open={!!editing} onOpenChange={(o) => !o && edit(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Nova aula" : "Editar aula"}</DialogTitle>
          </DialogHeader>
          {editing && (
            <LessonEditor
              key={editing === "new" ? "new" : editing.id}
              lesson={editing === "new" ? undefined : editing}
              onDone={() => edit(null)}
            />
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && remove(null)}
        title="Excluir aula?"
        description="A aula e o progresso dos alunos nela serão apagados."
        confirmLabel="Excluir aula"
        variant="destructive"
        loading={save.isPending}
        onConfirm={() =>
          removing &&
          save.mutate(() => academyDb.from("academy_lessons").delete().eq("id", removing.id), {
            onSuccess: () => {
              toast.success("Aula excluída");
              remove(null);
            },
          })
        }
      />
    </Tabs>
  );
}

function Students() {
  const users = useAdminAccountAccess();
  const [id, select] = useState("");
  const save = useSave();
  const enrollment = useQuery({
    queryKey: ["academy", "student", id],
    enabled: !!id,
    queryFn: () =>
      read<Array<{ modules: AcademyModule[]; project_start: string | null }>>(
        academyDb.from("academy_students").select("*").eq("user_id", id),
      ),
  });
  const student = enrollment.data?.[0];
  const [mods, setMods] = useState<AcademyModule[]>([]);
  const [start, setStart] = useState("");
  useEffect(() => {
    setMods(student?.modules ?? []);
    setStart(student?.project_start ?? "");
  }, [student, id]);
  const trial = users.data?.find((u) => u.access.user_id === id)?.access.status === "trial";
  const options = (users.data ?? [])
    .filter((u) => u.access.status !== "admin")
    .map((u) => ({ value: u.access.user_id, label: u.nome || u.email || u.access.user_id, hint: u.email }));

  function enroll(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    save.mutate(
      () =>
        academyDb.from("academy_students").upsert({
          user_id: id,
          modules: mods,
          project_start: start || null,
        }),
      { onSuccess: () => toast.success("Acesso salvo") },
    );
  }

  return (
    <section className="max-w-xl space-y-4 rounded-xl border border-border bg-card p-5">
      <div>
        <h3 className="font-semibold">Acesso e início do projeto</h3>
        <p className="text-sm text-muted-foreground">
          Libere os módulos de cada cliente. A data de início define o prazo de cada aula.
        </p>
      </div>
      <SearchSelect
        label="Aluno"
        options={options}
        value={id}
        onChange={select}
        placeholder="Selecione um aluno"
        searchPlaceholder="Buscar por nome ou e-mail"
      />
      {(users.isError || enrollment.isError) && (
        <p role="alert" className="text-sm text-destructive">
          Erro ao consultar alunos.
        </p>
      )}
      {enrollment.data && id && (
        <form onSubmit={enroll} className="space-y-4">
          {trial && (
            <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
              Durante o teste, somente o módulo CRM fica disponível. As liberações abaixo valem depois do teste.
            </p>
          )}
          <div className="space-y-2">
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
          <div className="space-y-1.5">
            <Label>Início do projeto</Label>
            <DatePickerField value={start} onChange={setStart} />
          </div>
          <Button disabled={save.isPending}>Salvar acesso</Button>
        </form>
      )}
    </section>
  );
}

function LessonEditor({ lesson: l, onDone }: { lesson?: Lesson; onDone: () => void }) {
  const save = useSave();
  const [module, setModule] = useState<AcademyModule>(l?.module ?? "crm");
  const [section, setSection] = useState(l?.section ?? "");
  const [video, setVideo] = useState(l?.video_url ?? "");
  const embed = toVideoEmbed(video);
  const sections = Object.keys(DASHBOARD_ROUTES)
    .filter((k) => k !== "academy")
    .map((k) => ({ value: k, label: k }));

  function publish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const field = (key: string) => String(data.get(key) || "").trim();
    const file = data.get("pdf") as File | null;
    if (!field("title") || !field("track")) return toast.error("Informe título e trilha.");
    if (video && !embed) return toast.error("Use um link do YouTube, Vimeo ou Panda Video.");
    if (!video && !file?.size && !l?.pdf) return toast.error("Inclua o link do vídeo ou um PDF.");
    save.mutate(
      async () => {
        let pdf = l?.pdf ?? null;
        if (file?.size) {
          const path = `${module}/${crypto.randomUUID()}.pdf`;
          pdf = (await read(bucket().upload(path, file, { contentType: "application/pdf" }))).path;
        }
        const row = {
          module,
          title: field("title"),
          description: field("description") || null,
          track: field("track"),
          position: Number(field("position") || 0),
          section: section || null,
          due_days: field("days") ? Number(field("days")) : null,
          video_url: video.trim() || null,
          pdf,
        };
        return l
          ? academyDb.from("academy_lessons").update(row).eq("id", l.id)
          : academyDb.from("academy_lessons").insert(row);
      },
      {
        onSuccess: () => {
          toast.success("Aula salva");
          onDone();
        },
      },
    );
  }

  return (
    <form onSubmit={publish} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <SearchSelect
          label="Módulo"
          options={MODULES.map((m) => ({ value: m.id, label: m.name }))}
          value={module}
          onChange={(v) => setModule(v as AcademyModule)}
          disabled={!!l?.pdf}
        />
        <SearchSelect
          label="Seção do CRM"
          options={sections}
          value={section}
          onChange={setSection}
          allowEmpty
          emptyLabel="Sem vínculo"
        />
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="lesson-title">Título</Label>
          <Input id="lesson-title" name="title" required maxLength={180} defaultValue={l?.title} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lesson-track">Trilha</Label>
          <Input id="lesson-track" name="track" required maxLength={120} defaultValue={l?.track} placeholder="Ex.: Primeiros passos" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="lesson-position">Ordem</Label>
            <Input id="lesson-position" type="number" min="0" name="position" defaultValue={l?.position ?? 1} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lesson-days">Prazo (dias)</Label>
            <Input id="lesson-days" type="number" min="0" max="3650" name="days" defaultValue={l?.due_days ?? ""} />
          </div>
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="lesson-video">Link do vídeo</Label>
          <Input
            id="lesson-video"
            type="url"
            value={video}
            onChange={(e) => setVideo(e.target.value)}
            placeholder="https://player-vz-....tv.pandavideo.com.br/embed/?v=... ou link do YouTube/Vimeo"
          />
          <p className={cn("text-xs", video && !embed ? "text-destructive" : "text-muted-foreground")}>
            {!video
              ? "Panda Video, Vimeo ou YouTube (não listado). O vídeo toca dentro do CRM."
              : embed
                ? `Reconhecido: ${VIDEO_PROVIDER_LABEL[embed.provider]}`
                : "Link não reconhecido. Use YouTube, Vimeo ou o link de embed do Panda Video."}
          </p>
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="lesson-description">Descrição</Label>
          <Textarea id="lesson-description" name="description" maxLength={4000} rows={3} defaultValue={l?.description ?? ""} />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="lesson-pdf">{l?.pdf ? "Substituir material em PDF" : "Material em PDF (opcional, até 25 MB)"}</Label>
          <Input id="lesson-pdf" type="file" name="pdf" accept="application/pdf" />
        </div>
      </div>
      <FormActions
        onCancel={onDone}
        loading={save.isPending}
        submitLabel={l ? "Salvar alterações" : "Publicar aula"}
      />
    </form>
  );
}
