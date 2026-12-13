import { useState, FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { Lock, GraduationCap } from "lucide-react";
import { toast } from "sonner";
import { addDays, parseISO, format } from "date-fns";
import { useAuth } from "@/contexts/AuthContext";
import {
  useAccountAccess,
  useAdminAccountAccess,
} from "@/hooks/useAccountAccess";
import { supabase as db } from "@/integrations/supabase/client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import DashboardLayout, {
  DASHBOARD_ROUTES,
} from "@/components/DashboardLayout";

type AcademyModule = "crm" | "growth" | "comercial";
const modules = new Map<AcademyModule, string>([
  ["crm", "CRM"],
  ["growth", "Growth"],
  ["comercial", "Comercial Assertivo"],
]);
type Lesson = {
  id: string;
  module: AcademyModule;
  title: string;
  section: string | null;
  track: string;
  position: number;
  due_days: number | null;
  video: string | null;
  pdf: string | null;
};
// A migração fica isolada na homologação; os tipos gerados da produção ainda
// não conhecem as tabelas da Academy. Mantemos o contrato local até a promoção.
const academyDb = db as unknown as SupabaseClient<any>;
const bucket = db.storage.from("academy");
const selectStyle = "block w-full rounded-md border bg-background p-2";
const panel = "rounded-xl border bg-card p-5 space-y-4";
async function read<T>(
  request: PromiseLike<{ data: T | null; error: unknown }>,
) {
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
    onError: () =>
      toast.error(
        "Não foi possível salvar. Confira os dados e suas permissões.",
      ),
  });
}
export default function Academy() {
  const { user, loading, signIn, signOut } = useAuth();
  const access = useAccountAccess();
  const login = useMutation({
    mutationFn: async (form: FormData) => {
      const { error } = await signIn(
        String(form.get("email")),
        String(form.get("password")),
      );
      if (error) throw error;
    },
  });
  if (loading || (user && access.isLoading)) return <p>Carregando…</p>;
  if (user && access.data?.allowed) {
    return (
      <DashboardLayout>
        <section className="relative mx-auto max-w-6xl space-y-6">
          <header className="flex items-center gap-4">
            <div className="rounded-xl bg-primary/10 p-3 text-primary">
              <GraduationCap size={30} />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                Avanzo Academy
              </h1>
              <p className="text-sm text-muted-foreground">
                Explore as trilhas e acompanhe seu progresso.
              </p>
            </div>
          </header>
          <Catalog key={user.id} uid={user.id} />
        </section>
      </DashboardLayout>
    );
  }
  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-10">
      <header className="flex items-center gap-3">
        <GraduationCap className="text-primary" size={32} />
        <h1 className="mr-auto text-2xl font-bold">Avanzo Academy</h1>
        {user && (
          <Button variant="outline" onClick={() => signOut()}>
            Sair
          </Button>
        )}
      </header>
      {user ? (
        <Catalog key={user.id} uid={user.id} />
      ) : (
        <form
          className={panel + " mx-auto max-w-sm"}
          onSubmit={(e) => {
            e.preventDefault();
            login.mutate(new FormData(e.currentTarget));
          }}
        >
          <h2 className="font-semibold">Entrar na Academy</h2>
          <label className="block">
            E-mail
            <Input name="email" type="email" required />
          </label>
          <label className="block">
            Senha
            <Input name="password" type="password" required />
          </label>
          {login.isError && (
            <p role="alert">Falha ao entrar. Confira seu e-mail e senha.</p>
          )}
          <Button disabled={login.isPending}>Entrar</Button>
        </form>
      )}
    </main>
  );
}
function Catalog({ uid }: { uid: string }) {
  const [params, setParams] = useSearchParams();
  const section = params.get("secao");
  const account = useAccountAccess();
  const [chosen, choose] = useState<AcademyModule | "">("");
  const [admin, manage] = useState(false);
  const options = { refetchInterval: 30000, gcTime: 0, retry: false } as const;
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
        academyDb
          .from("academy_lessons")
          .select("*")
          .order("track")
          .order("position")
          .order("title"),
      ),
  });
  const progress = useQuery({
    ...options,
    queryKey: [...key, "progress"],
    queryFn: () =>
      read<Array<{ lesson_id: string }>>(
        academyDb.from("academy_progress").select("lesson_id"),
      ),
  });
  const project = useQuery({
    ...options,
    queryKey: [...key, "project"],
    queryFn: () =>
      read<Array<{ project_start: string | null }>>(
        academyDb
          .from("academy_students")
          .select("project_start")
          .eq("user_id", uid),
      ),
  });
  const allowed = permissions.isError ? [] : (permissions.data ?? []);
  const lessons = catalog.data ?? [];
  const done = new Set(progress.data?.map((p) => p.lesson_id));
  const start = project.data?.[0]?.project_start;
  const failed = [permissions, catalog, progress, project].filter(
    (q) => q.isError,
  );
  const unavailable = permissions.isError || catalog.isError;
  const missingSchema = failed.some((q) =>
    ["PGRST202", "PGRST205", "42P01", "42883"].includes(
      (q.error as { code?: string })?.code ?? "",
    ),
  );
  const ready = !unavailable && !!permissions.data && !!catalog.data;
  const hasProgress = !!progress.data && !progress.isError;
  const current = chosen && allowed.includes(chosen) ? chosen : allowed[0];
  const visible = lessons.filter(
    (l) =>
      allowed.includes(l.module) &&
      (section ? l.section === section : l.module === current),
  );
  const completed = visible.filter((l) => done.has(l.id)).length;
  return (
    <>
      <div className="flex flex-wrap items-center gap-4">
        {section && account.data?.allowed && (
          <Link
            className="text-primary"
            to={DASHBOARD_ROUTES[section || ""] || "/inicio"}
          >
            ← Voltar ao CRM
          </Link>
        )}
        {ready && account.data?.status === "admin" && (
          <Button variant="outline" onClick={() => manage(!admin)}>
            {admin ? "Ver aulas" : "Administrar Academy"}
          </Button>
        )}
      </div>
      {failed.length > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-5"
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
                  : [
                      progress.isError && "Progresso indisponível.",
                      project.isError && "Data de início indisponível.",
                    ]
                      .filter(Boolean)
                      .join(" ")}
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => failed.forEach((q) => void q.refetch())}
          >
            Tentar novamente
          </Button>
        </div>
      )}
      {ready && admin && account.data?.status === "admin" ? (
        <Administration lessons={lessons} />
      ) : (
        <>
          <nav className="grid gap-3 sm:grid-cols-3">
            {Array.from(modules, ([id, name]) => (
              <button
                key={id}
                disabled={!ready || !allowed.includes(id)}
                className={
                  "rounded-xl border bg-card p-5 transition-colors enabled:hover:border-primary/60" +
                  " text-left font-semibold disabled:text-muted-foreground " +
                  (!section && current === id
                    ? "border-primary bg-primary/5"
                    : "")
                }
                onClick={() => {
                  choose(id);
                  setParams({});
                }}
              >
                <span className="block text-base">{name}</span>
                {!permissions.data || permissions.isError ? (
                  <span className="mt-2 block text-sm font-normal">
                    {permissions.isError
                      ? "Acesso indisponível"
                      : "Verificando acesso…"}
                  </span>
                ) : allowed.includes(id) ? (
                  <span className="mt-2 block text-sm font-normal text-primary">
                    {catalog.data
                      ? lessons.filter((l) => l.module === id).length + " aulas"
                      : "Liberado"}
                  </span>
                ) : (
                  <span className="mt-2 flex items-center gap-1 text-sm font-normal">
                    <Lock size={14} />
                    Bloqueado
                  </span>
                )}
              </button>
            ))}
          </nav>
          {section && (
            <div>
              Aulas da seção · {section}{" "}
              <Button variant="link" onClick={() => setParams({})}>
                Todos os módulos
              </Button>
            </div>
          )}
          {unavailable ? null : !ready ? (
            <p>Carregando aulas…</p>
          ) : !visible.length ? (
            <p>
              {allowed.length
                ? "Nenhuma aula disponível nesta seleção."
                : "Nenhum módulo liberado para esta conta."}
            </p>
          ) : (
            <>
              {hasProgress && (
                <>
                  <p>
                    {completed} de {visible.length} aulas concluídas
                  </p>
                  <progress
                    className="w-full accent-primary"
                    max={visible.length}
                    value={completed}
                  />
                </>
              )}
              {visible.map((lesson, i) => (
                <div key={lesson.id} className="space-y-3">
                  {visible[i - 1]?.track !== lesson.track && (
                    <h2 className="text-xl font-semibold">{lesson.track}</h2>
                  )}
                  <LessonCard
                    lesson={lesson}
                    start={start}
                    done={hasProgress ? done.has(lesson.id) : undefined}
                    uid={uid}
                  />
                </div>
              ))}
            </>
          )}
        </>
      )}
    </>
  );
}
function LessonCard({
  lesson: l,
  start,
  done,
  uid,
}: {
  lesson: Lesson;
  start?: string | null;
  done?: boolean;
  uid: string;
}) {
  const [open, toggle] = useState(false);
  const save = useSave();
  const media = useQuery({
    queryKey: ["academy", uid, l.id, l.video, l.pdf],
    enabled: open,
    gcTime: 0,
    queryFn: async () => {
      const sign = async (path: string | null) =>
        path
          ? (await read(bucket.createSignedUrl(path, 3600))).signedUrl
          : null;
      return Promise.all([sign(l.video), sign(l.pdf)]);
    },
  });
  return (
    <article className={panel}>
      <p className="text-sm text-muted-foreground">
        {modules.get(l.module)}{" "}
        {l.due_days !== null &&
          (start
            ? " · Prazo " +
              format(addDays(parseISO(start), l.due_days), "dd/MM/yyyy")
            : " · " + l.due_days + " dias após o início do projeto")}
      </p>
      <h3 className="font-semibold">{l.title}</h3>
      {open &&
        (media.isError ? (
          <Button onClick={() => media.refetch()}>Recarregar material</Button>
        ) : media.data ? (
          <>
            {media.data[0] && (
              <video
                controls
                className="w-full rounded-lg"
                src={media.data[0]}
              />
            )}
            {media.data[1] && (
              <a
                className="block text-primary underline"
                target="_blank"
                rel="noreferrer"
                href={media.data[1]}
              >
                Abrir PDF
              </a>
            )}
          </>
        ) : (
          <p>Carregando material…</p>
        ))}
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => toggle(!open)}>
          {open ? "Fechar aula" : "Abrir aula"}
        </Button>
        <Button
          variant="outline"
          disabled={save.isPending || done === undefined}
          onClick={() =>
            save.mutate(() =>
              done
                ? academyDb
                    .from("academy_progress")
                    .delete()
                    .eq("lesson_id", l.id)
                : academyDb
                    .from("academy_progress")
                    .insert({ lesson_id: l.id }),
            )
          }
        >
          {done === undefined
            ? "Progresso indisponível"
            : done
              ? "✓ Concluída · Desfazer"
              : "Marcar como concluída"}
        </Button>
      </div>
    </article>
  );
}
function Administration({ lessons }: { lessons: Lesson[] }) {
  const users = useAdminAccountAccess();
  const [id, select] = useState("");
  const save = useSave();
  const enrollment = useQuery({
    queryKey: ["academy", "student", id],
    enabled: !!id,
    queryFn: () =>
      read(academyDb.from("academy_students").select("*").eq("user_id", id)),
  });
  const student = enrollment.data?.[0];
  const trial =
    users.data?.find((u) => u.access.user_id === id)?.access.status === "trial";
  function enroll(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    save.mutate(
      () =>
        academyDb.from("academy_students").upsert({
          user_id: id,
          modules: f.getAll("module").map(String),
          project_start: String(f.get("start")) || null,
        }),
      { onSuccess: () => toast.success("Acesso salvo") },
    );
  }
  return (
    <>
      <section className={panel}>
        <h2 className="font-semibold">Acesso e início do projeto</h2>
        <select
          aria-label="Aluno"
          className={selectStyle}
          value={id}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">Selecione um aluno</option>
          {users.data
            ?.filter((u) => u.access.status !== "admin")
            .map((u) => (
              <option value={u.access.user_id} key={u.access.user_id}>
                {u.nome} · {u.email}
              </option>
            ))}
        </select>
        {(users.isError || enrollment.isError) && (
          <p role="alert">Erro ao consultar alunos.</p>
        )}
        {enrollment.data && id && (
          <form key={id} onSubmit={enroll} className="space-y-4">
            {trial && (
              <p>
                Durante o teste, somente CRM fica disponível. As liberações
                abaixo valerão após o teste.
              </p>
            )}
            {Array.from(modules, ([key, label]) => (
              <label key={key} className="block">
                <input
                  type="checkbox"
                  name="module"
                  value={key}
                  defaultChecked={student?.modules.includes(key)}
                />{" "}
                {label}
              </label>
            ))}
            <label className="block">
              Início do projeto
              <Input
                type="date"
                name="start"
                defaultValue={student?.project_start || ""}
              />
            </label>
            <Button disabled={save.isPending}>Salvar acesso</Button>
          </form>
        )}
      </section>
      <LessonEditor />
      {lessons.map((l) => (
        <details key={l.id} className={panel}>
          <summary className="cursor-pointer">
            {modules.get(l.module)} · {l.track} · {l.title}
          </summary>
          <LessonEditor lesson={l} />
        </details>
      ))}
    </>
  );
}
function LessonEditor({ lesson: l }: { lesson?: Lesson }) {
  const save = useSave();
  function publish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const field = (key: string) => String(data.get(key) || "").trim();
    const module = l?.module || field("module");
    if (!field("title") || !field("track"))
      return toast.error("Informe título e trilha.");
    if (
      !l &&
      !(data.get("video") as File).size &&
      !(data.get("pdf") as File).size
    )
      return toast.error("Inclua vídeo ou PDF.");
    save.mutate(
      async () => {
        const upload = async (key: string, existing?: string | null) => {
          const file = data.get(key) as File;
          if (!file.size) return existing || null;
          const path =
            module +
            "/" +
            crypto.randomUUID() +
            (key === "video" ? ".mp4" : ".pdf");
          return (await read(bucket.upload(path, file))).path;
        };
        const row = {
          module,
          title: field("title"),
          track: field("track"),
          position: Number(field("position")),
          section: field("section") || null,
          due_days: field("days") ? Number(field("days")) : null,
          video: await upload("video", l?.video),
          pdf: await upload("pdf", l?.pdf),
        };
        return l
          ? academyDb.from("academy_lessons").update(row).eq("id", l.id)
          : academyDb.from("academy_lessons").insert(row);
      },
      {
        onSuccess: () => {
          toast.success("Aula salva");
          form.reset();
        },
      },
    );
  }
  return (
    <form onSubmit={publish} className={panel}>
      <h2 className="font-semibold">{l ? "Editar aula" : "Nova aula"}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          Módulo
          <select
            className={selectStyle}
            disabled={!!l}
            defaultValue={l?.module}
            name="module"
          >
            {Array.from(modules, ([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          Seção do CRM
          <select
            className={selectStyle}
            name="section"
            defaultValue={l?.section || ""}
          >
            <option value="">Sem vínculo</option>
            {Object.keys(DASHBOARD_ROUTES)
              .filter((k) => k !== "academy")
              .map((k) => (
                <option key={k}>{k}</option>
              ))}
          </select>
        </label>
        <label>
          Título
          <Input
            name="title"
            required
            maxLength={180}
            defaultValue={l?.title}
          />
        </label>
        <label>
          Trilha
          <Input name="track" required defaultValue={l?.track} />
        </label>
        <label>
          Ordem
          <Input
            type="number"
            min="0"
            required
            name="position"
            defaultValue={l?.position ?? 1}
          />
        </label>
        <label>
          Prazo em dias após o início
          <Input
            type="number"
            min="0"
            max="3650"
            name="days"
            defaultValue={l?.due_days ?? ""}
          />
        </label>
        <label>
          {l?.video ? "Substituir vídeo" : "Vídeo"} (MP4)
          <Input type="file" name="video" accept="video/mp4" />
        </label>
        <label>
          {l?.pdf ? "Substituir PDF" : "Material PDF"}
          <Input type="file" name="pdf" accept="application/pdf" />
        </label>
      </div>
      <Button disabled={save.isPending}>
        {save.isPending
          ? "Salvando…"
          : l
            ? "Salvar alterações"
            : "Publicar aula"}
      </Button>
      {l && (
        <Button
          className="ml-3"
          type="button"
          variant="destructive"
          disabled={save.isPending}
          onClick={() => {
            if (confirm("Excluir a aula e todo o progresso associado?"))
              save.mutate(() =>
                academyDb.from("academy_lessons").delete().eq("id", l.id),
              );
          }}
        >
          Excluir aula
        </Button>
      )}
    </form>
  );
}
