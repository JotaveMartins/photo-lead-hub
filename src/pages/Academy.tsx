import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  FileText,
  GraduationCap,
  Lock,
  PlayCircle,
  Settings2,
} from "lucide-react";
import { toast } from "sonner";
import { format, isBefore, startOfDay } from "date-fns";
import { useAuth } from "@/contexts/AuthContext";
import { useAccountAccess } from "@/hooks/useAccountAccess";
import { academyUnlockUrl, isAcademyOnly } from "@/lib/accountAccess";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import DashboardLayout, { DASHBOARD_ROUTES, DASHBOARD_TITLES } from "@/components/DashboardLayout";
import { Administration } from "@/components/academy/AcademyAdmin";
import {
  AcademyModule,
  Lesson,
  MISSING_SCHEMA,
  MODULES,
  Track,
  TrackGroup,
  academyDb,
  bucket,
  coverUrl,
  defaultCover,
  dueDate,
  moduleName,
  read,
  tracksOf,
  useSave,
} from "@/components/academy/shared";
import { cn } from "@/lib/utils";
import { toVideoEmbed } from "@/lib/videoEmbed";
import academyBanner from "@/assets/academy-banner.webp";

export type { Lesson } from "@/components/academy/shared";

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
  if (user && (access.data?.allowed || isAcademyOnly(access.data))) {
    return (
      <DashboardLayout>
        <section className="relative mx-auto max-w-[1400px] space-y-6">
          <Catalog key={user.id} uid={user.id} />
        </section>
      </DashboardLayout>
    );
  }
  return (
    <main className="mx-auto max-w-[1400px] space-y-6 px-4 py-8">
      <header className="flex items-center gap-3">
        <GraduationCap className="text-primary" size={28} />
        <h1 className="mr-auto font-display text-xl font-bold">Avanzo Academy</h1>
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
  const areaParam = params.get("area") as AcademyModule | null;
  const trackParam = params.get("modulo");
  const lessonParam = params.get("aula");
  const account = useAccountAccess();
  const isAdmin = account.data?.status === "admin";
  const [adminOpen, setAdminOpen] = useState(false);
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
      read<Lesson[]>(academyDb.from("academy_lessons").select("*").order("track").order("position").order("title")),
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
  // Capas e banner são opcionais: se o banco ainda não tiver as tabelas, a vitrine usa capas padrão.
  const showcase = useQuery({
    ...options,
    queryKey: [...key, "showcase"],
    queryFn: async () => {
      const [tracks, settings] = await Promise.all([
        read<Track[]>(academyDb.from("academy_tracks").select("module,name,cover,position")),
        read<Array<{ banner: string | null }>>(academyDb.from("academy_settings").select("banner")),
      ]);
      return { tracks, banner: settings[0]?.banner ?? null };
    },
  });

  const allowed = useMemo(
    () => (permissions.isError ? [] : (permissions.data ?? [])),
    [permissions.isError, permissions.data],
  );
  const allLessons = useMemo(() => catalog.data ?? [], [catalog.data]);
  // O administrador recebe também os rascunhos; a vitrine mostra só o que o aluno vê.
  const lessons = useMemo(() => allLessons.filter((l) => l.published !== false), [allLessons]);
  const tracks = useMemo(() => showcase.data?.tracks ?? [], [showcase.data]);
  const done = useMemo(() => new Set(progress.data?.map((p) => p.lesson_id)), [progress.data]);
  const start = project.data?.[0]?.project_start;
  const failed = [permissions, catalog, progress, project].filter((q) => q.isError);
  const unavailable = permissions.isError || catalog.isError;
  const missingSchema = failed.some((q) => MISSING_SCHEMA.includes((q.error as { code?: string })?.code ?? ""));
  const ready = !unavailable && !!permissions.data && !!catalog.data;
  const hasProgress = !!progress.data && !progress.isError;

  const area = areaParam && allowed.includes(areaParam) ? areaParam : null;
  const backTo = section ? DASHBOARD_ROUTES[section] : null;
  const goHome = () => setParams({});

  const alert =
    failed.length > 0 ? (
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
    ) : null;

  // Tela de aula: aulas de uma tela do CRM (atalho do menu) ou de uma área inteira.
  if (ready && (section || (area && trackParam))) {
    const subset = lessons.filter((l) =>
      allowed.includes(l.module) && (section ? l.section === section : l.module === area),
    );
    const groups = section
      ? MODULES.flatMap((m) => tracksOf(m.id, subset, []))
      : tracksOf(area!, subset, tracks).filter((g) => g.lessons.length);
    const title = section
      ? `Aulas de ${DASHBOARD_TITLES[section] ?? section}`
      : moduleName(area!);
    return (
      <>
        {alert}
        <LessonView
          uid={uid}
          title={title}
          groups={groups}
          initialTrack={section ? null : trackParam}
          lessonId={lessonParam}
          done={done}
          hasProgress={hasProgress}
          start={start}
          onSelect={(id, track) =>
            setParams(
              section ? { secao: section, aula: id } : { area: area!, modulo: track, aula: id },
              { replace: true },
            )
          }
          back={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="ghost" size="sm" className="-ml-2" onClick={goHome}>
                <ArrowLeft className="h-4 w-4" /> Início da Academy
              </Button>
              {backTo && !standalone && !isAcademyOnly(account.data) && (
                <Button variant="outline" size="sm" asChild>
                  <Link to={backTo}>Voltar ao CRM</Link>
                </Button>
              )}
            </div>
          }
        />
      </>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">Avanzo Academy</h1>
          <p className="text-sm text-muted-foreground">Trilhas de aulas para tirar o máximo do CRM e da assessoria.</p>
        </div>
        {ready && isAdmin && (
          <Button variant={adminOpen ? "default" : "outline"} onClick={() => setAdminOpen((v) => !v)}>
            <Settings2 className="h-4 w-4" /> {adminOpen ? "Ver como aluno" : "Administrar"}
          </Button>
        )}
      </div>

      {alert}

      {ready && isAdmin && adminOpen ? (
        <Administration
          lessons={allLessons}
          tracks={tracks}
          banner={showcase.data?.banner ?? null}
          coversReady={!!showcase.data}
        />
      ) : (
        <Home
          ready={ready}
          unavailable={unavailable}
          permissionsError={permissions.isError}
          allowed={allowed}
          lessons={lessons}
          tracks={tracks}
          banner={showcase.data?.banner ?? null}
          done={done}
          hasProgress={hasProgress}
          onOpen={(module, track, lessonId) =>
            setParams(lessonId ? { area: module, modulo: track, aula: lessonId } : { area: module, modulo: track })
          }
        />
      )}
    </>
  );
}

function Banner({ banner }: { banner: string | null }) {
  const url = coverUrl(banner);
  const [broken, setBroken] = useState(false);
  return (
    <img
      src={url && !broken ? url : academyBanner}
      alt="Avanzo Academy"
      onError={() => setBroken(true)}
      className="aspect-[3/1] max-h-[380px] w-full rounded-2xl border border-border object-cover"
    />
  );
}

function Home({
  ready,
  unavailable,
  permissionsError,
  allowed,
  lessons,
  tracks,
  banner,
  done,
  hasProgress,
  onOpen,
}: {
  ready: boolean;
  unavailable: boolean;
  permissionsError: boolean;
  allowed: AcademyModule[];
  lessons: Lesson[];
  tracks: Track[];
  banner: string | null;
  done: Set<string>;
  hasProgress: boolean;
  onOpen: (module: AcademyModule, track: string, lessonId?: string) => void;
}) {
  // Continuar de onde parou: primeira aula pendente do módulo em que o aluno já começou.
  const resume = useMemo(() => {
    if (!hasProgress) return null;
    for (const m of MODULES) {
      if (!allowed.includes(m.id)) continue;
      for (const g of tracksOf(m.id, lessons, tracks)) {
        const started = g.lessons.some((l) => done.has(l.id));
        const next = g.lessons.find((l) => !done.has(l.id));
        if (started && next) return { module: m.id, track: g.name, lesson: next };
      }
    }
    return null;
  }, [allowed, lessons, tracks, done, hasProgress]);

  const rows = MODULES.map((m) => ({
    ...m,
    open: allowed.includes(m.id),
    groups: tracksOf(m.id, allowed.includes(m.id) ? lessons : [], tracks),
  }));

  return (
    <div className="space-y-8">
      <Banner banner={banner} />

      {resume && (
        <button
          onClick={() => onOpen(resume.module, resume.track, resume.lesson.id)}
          className="flex w-full items-center gap-4 rounded-xl border border-primary/40 bg-primary/5 p-4 text-left transition-colors hover:bg-primary/10"
        >
          <PlayCircle className="h-9 w-9 shrink-0 text-primary" />
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-medium uppercase tracking-wide text-primary">Continuar de onde parei</span>
            <span className="block truncate font-semibold">{resume.lesson.title}</span>
            <span className="block text-xs text-muted-foreground">
              {moduleName(resume.module)} · {resume.track}
            </span>
          </span>
          <ChevronRight className="h-5 w-5 text-muted-foreground" />
        </button>
      )}

      {unavailable ? null : !ready ? (
        <p className="text-sm text-muted-foreground">Carregando aulas...</p>
      ) : !rows.some((r) => r.groups.length || r.open) ? (
        <EmptyState
          icon={BookOpen}
          title="Nenhum módulo liberado para esta conta"
          description="Fale com a equipe Avanzo para liberar os módulos do seu plano."
        />
      ) : (
        rows.map((row) => {
          const total = row.groups.reduce((n, g) => n + g.lessons.length, 0);
          const completed = row.groups.reduce((n, g) => n + g.lessons.filter((l) => done.has(l.id)).length, 0);
          return (
            <section key={row.id} aria-label={row.name} className="space-y-3">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
                    {row.name}
                    {!row.open && <Lock className="h-4 w-4 text-muted-foreground" aria-label="Bloqueado" />}
                  </h2>
                  <p className="text-xs text-muted-foreground">{row.description}</p>
                  {!row.open && !permissionsError && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Conteúdo exclusivo para clientes da assessoria Avanzo.{" "}
                      <a
                        href={academyUnlockUrl(row.name)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-primary underline-offset-2 hover:underline"
                      >
                        Falar com a Avanzo para liberar
                      </a>
                    </p>
                  )}
                </div>
                {row.open && hasProgress && total > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {completed} de {total} aulas concluídas
                  </p>
                )}
              </div>
              {!row.groups.length ? (
                <p className="rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">
                  {permissionsError && !row.open
                    ? "Acesso indisponível no momento."
                    : "Em breve. Os conteúdos desta área estão em produção."}
                </p>
              ) : (
                <div className="-mx-1 flex snap-x gap-4 overflow-x-auto px-1 pb-3">
                  {row.groups.map((g) => (
                    <TrackCard
                      key={g.name}
                      group={g}
                      locked={!row.open}
                      done={done}
                      hasProgress={hasProgress}
                      onOpen={() => onOpen(row.id, g.name)}
                    />
                  ))}
                </div>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}

function Cover({ group, className }: { group: TrackGroup; className?: string }) {
  const uploaded = coverUrl(group.cover);
  const fallback = defaultCover(group.name);
  const [failed, setFailed] = useState(false);
  const url = uploaded && !failed ? uploaded : fallback;
  const [broken, setBroken] = useState(false);
  if (url && !broken) {
    return <img src={url} alt="" loading="lazy" onError={() => (url === uploaded && fallback ? setFailed(true) : setBroken(true))} className={cn("h-full w-full object-cover", className)} />;
  }
  return (
    <div
      className={cn(
        "relative flex h-full w-full items-center justify-center overflow-hidden bg-[linear-gradient(160deg,hsl(222_60%_12%),hsl(222_47%_4%))] p-3 text-center",
        className,
      )}
    >
      <div aria-hidden className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-primary/20 blur-3xl" />
      <span className="relative font-display text-lg font-bold leading-tight text-foreground">{group.name}</span>
    </div>
  );
}

function TrackCard({
  group,
  locked,
  done,
  hasProgress,
  onOpen,
}: {
  group: TrackGroup;
  locked: boolean;
  done: Set<string>;
  hasProgress: boolean;
  onOpen: () => void;
}) {
  const total = group.lessons.length;
  const soon = !locked && total === 0;
  const completed = group.lessons.filter((l) => done.has(l.id)).length;
  const pct = total ? Math.round((completed / total) * 100) : 0;
  return (
    <button
      type="button"
      disabled={soon}
      onClick={locked ? () => window.open(academyUnlockUrl(group.name), "_blank", "noopener,noreferrer") : onOpen}
      aria-label={locked ? `${group.name} (bloqueado, falar com a Avanzo para liberar)` : soon ? `${group.name} (em breve)` : group.name}
      className="group w-[150px] shrink-0 snap-start text-left sm:w-[190px] lg:w-[230px]"
    >
      <span className="relative block aspect-[2/3] overflow-hidden rounded-xl border border-border bg-card transition-all duration-200 group-enabled:group-hover:-translate-y-1 group-enabled:group-hover:border-primary/70 group-enabled:group-hover:shadow-glow">
        <Cover group={group} className={cn(locked && "opacity-40 grayscale", soon && "opacity-60")} />
        {soon && (
          <span className="absolute left-2 top-2 rounded-full bg-background/85 px-2 py-0.5 text-[11px] font-medium text-primary">
            Em breve
          </span>
        )}
        {locked && (
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="rounded-full bg-background/80 p-3">
              <Lock className="h-5 w-5 text-muted-foreground" />
            </span>
          </span>
        )}
        {!locked && hasProgress && total > 0 && (
          <span className="absolute inset-x-0 bottom-0 h-1 bg-background/60">
            <span className="block h-full bg-primary" style={{ width: `${pct}%` }} />
          </span>
        )}
      </span>
      <span className="mt-2 block truncate text-sm font-medium">{group.name}</span>
      <span className="block text-xs text-muted-foreground">
        {locked
          ? "Bloqueado · clique para liberar"
          : soon
            ? "Em breve"
            : `${total} ${total === 1 ? "aula" : "aulas"}${hasProgress && total ? ` · ${pct}%` : ""}`}
      </span>
    </button>
  );
}

function LessonView({
  uid,
  title,
  groups,
  initialTrack,
  lessonId,
  done,
  hasProgress,
  start,
  onSelect,
  back,
}: {
  uid: string;
  title: string;
  groups: TrackGroup[];
  initialTrack: string | null;
  lessonId: string | null;
  done: Set<string>;
  hasProgress: boolean;
  start?: string | null;
  onSelect: (id: string, track: string) => void;
  back: React.ReactNode;
}) {
  const ordered = useMemo(() => groups.flatMap((g) => g.lessons.map((l) => ({ lesson: l, track: g.name }))), [groups]);
  const inTrack = ordered.filter((x) => !initialTrack || x.track === initialTrack);
  const current =
    ordered.find((x) => x.lesson.id === lessonId) ??
    inTrack.find((x) => !done.has(x.lesson.id)) ??
    inTrack[0] ??
    ordered[0];
  const [open, setOpen] = useState<Set<string>>(() => new Set(current ? [current.track] : []));
  useEffect(() => {
    if (current) setOpen((s) => (s.has(current.track) ? s : new Set([...s, current.track])));
  }, [current?.track]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!current) {
    return (
      <div className="space-y-4">
        {back}
        <EmptyState
          icon={BookOpen}
          title="Nenhuma aula disponível nesta seleção"
          description="Novas aulas aparecem aqui assim que forem publicadas."
        />
      </div>
    );
  }

  const index = ordered.indexOf(current);
  const prev = ordered[index - 1];
  const next = ordered[index + 1];
  const completed = ordered.filter((x) => done.has(x.lesson.id)).length;

  return (
    <div className="space-y-4">
      {back}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <LessonPlayer
          lesson={current.lesson}
          track={current.track}
          position={`Aula ${index + 1} de ${ordered.length}`}
          start={start}
          done={hasProgress ? done.has(current.lesson.id) : undefined}
          uid={uid}
          onPrev={prev ? () => onSelect(prev.lesson.id, prev.track) : undefined}
          onNext={next ? () => onSelect(next.lesson.id, next.track) : undefined}
          onCompleted={() => {
            const after = ordered.slice(index + 1).find((x) => !done.has(x.lesson.id)) ?? next;
            if (after) onSelect(after.lesson.id, after.track);
          }}
        />
        <aside className="overflow-hidden rounded-xl border border-border bg-card lg:sticky lg:top-6 lg:self-start">
          <div className="space-y-2 border-b border-border p-4">
            <p className="font-display font-semibold">{title}</p>
            {hasProgress && (
              <>
                <p className="text-xs text-muted-foreground">
                  {completed} de {ordered.length} aulas concluídas
                </p>
                <Progress value={(completed / ordered.length) * 100} className="h-1.5" />
              </>
            )}
          </div>
          <div className="max-h-[65vh] overflow-y-auto">
            {groups.map((g) => {
              const isOpen = open.has(g.name);
              const doneOf = g.lessons.filter((l) => done.has(l.id)).length;
              return (
                <div key={g.name} className="border-b border-border last:border-b-0">
                  <button
                    onClick={() =>
                      setOpen((s) => {
                        const copy = new Set(s);
                        if (copy.has(g.name)) copy.delete(g.name);
                        else copy.add(g.name);
                        return copy;
                      })
                    }
                    aria-expanded={isOpen}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50"
                  >
                    <span className="block aspect-[2/3] w-9 shrink-0 overflow-hidden rounded-md border border-border">
                      <Cover group={g} className="[&>span]:text-[8px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{g.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {hasProgress ? `${doneOf} de ${g.lessons.length}` : g.lessons.length}{" "}
                        {g.lessons.length === 1 ? "aula" : "aulas"}
                      </span>
                    </span>
                    <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", !isOpen && "-rotate-90")} />
                  </button>
                  {isOpen && (
                    <ol className="space-y-0.5 px-2 pb-2">
                      {g.lessons.map((lesson) => {
                        const isDone = done.has(lesson.id);
                        const due = dueDate(start, lesson.due_days);
                        const late = !isDone && due && isBefore(due, startOfDay(new Date()));
                        const active = current.lesson.id === lesson.id;
                        return (
                          <li key={lesson.id}>
                            <button
                              onClick={() => onSelect(lesson.id, g.name)}
                              aria-current={active ? "true" : undefined}
                              className={cn(
                                "flex w-full items-start gap-2.5 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-muted",
                                active && "bg-primary/10 text-primary",
                              )}
                            >
                              {isDone ? (
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-label="Concluída" />
                              ) : active ? (
                                <PlayCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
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
                  )}
                </div>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}

function LessonPlayer({
  lesson: l,
  track,
  position,
  start,
  done,
  uid,
  onPrev,
  onNext,
  onCompleted,
}: {
  lesson: Lesson;
  track: string;
  position: string;
  start?: string | null;
  done?: boolean;
  uid: string;
  onPrev?: () => void;
  onNext?: () => void;
  onCompleted: () => void;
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
    <article className="min-w-0 space-y-4" key={`${uid}-${l.id}`}>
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
        <div className="flex aspect-video flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-muted/30 text-sm text-muted-foreground">
          <FileText className="h-8 w-8" />
          {l.video_url ? "Link de vídeo não reconhecido." : "Esta aula é um material em PDF."}
          {l.pdf && !l.video_url && (
            <Button disabled={pdf.isPending} onClick={() => pdf.mutate()}>
              Abrir material
            </Button>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>
              {moduleName(l.module)} · {track} · {position}
            </span>
            {l.due_days !== null &&
              (due ? (
                <Badge variant={late ? "destructive" : "outline"}>Prazo {format(due, "dd/MM/yyyy")}</Badge>
              ) : (
                <Badge variant="outline">{l.due_days} dias após o início do projeto</Badge>
              ))}
          </p>
          <h2 className="font-display text-xl font-semibold">{l.title}</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="icon" disabled={!onPrev} onClick={onPrev} aria-label="Aula anterior" title="Aula anterior">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            disabled={save.isPending || done === undefined}
            variant={done ? "outline" : "default"}
            onClick={() =>
              save.mutate(
                () =>
                  done
                    ? academyDb.from("academy_progress").delete().eq("lesson_id", l.id)
                    : academyDb.from("academy_progress").insert({ lesson_id: l.id }),
                { onSuccess: () => !done && onCompleted() },
              )
            }
          >
            {done === undefined ? (
              "Progresso indisponível"
            ) : done ? (
              <>
                <CheckCircle2 className="h-4 w-4" /> Concluída
              </>
            ) : (
              "Marcar como concluída"
            )}
          </Button>
          <Button variant="outline" disabled={!onNext} onClick={onNext} aria-label="Próxima aula" title="Próxima aula">
            <span className="hidden sm:inline">Próxima aula</span> <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <Tabs defaultValue="descricao">
        <TabsList>
          <TabsTrigger value="descricao">Descrição</TabsTrigger>
          <TabsTrigger value="materiais">Materiais{l.pdf ? " (1)" : ""}</TabsTrigger>
        </TabsList>
        <TabsContent value="descricao" className="mt-3">
          {l.description ? (
            <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{l.description}</p>
          ) : (
            <p className="text-sm text-muted-foreground">Esta aula não tem descrição.</p>
          )}
        </TabsContent>
        <TabsContent value="materiais" className="mt-3">
          {l.pdf ? (
            <Button variant="outline" disabled={pdf.isPending} onClick={() => pdf.mutate()}>
              <FileText className="h-4 w-4" /> Abrir material em PDF
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">Nenhum material complementar nesta aula.</p>
          )}
        </TabsContent>
      </Tabs>
    </article>
  );
}
