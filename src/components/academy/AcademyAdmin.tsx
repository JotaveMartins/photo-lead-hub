import { useEffect, useState, FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, ImageIcon, ImagePlus, Pencil, PlayCircle, Plus, Trash2, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { useAdminAccountAccess } from "@/hooks/useAccountAccess";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormActions } from "@/components/ui/form-actions";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import SearchSelect from "@/components/SearchSelect";
import DatePickerField from "@/components/DatePickerField";
import { DASHBOARD_ROUTES } from "@/components/DashboardLayout";
import { cn } from "@/lib/utils";
import { toVideoEmbed, VIDEO_PROVIDER_LABEL } from "@/lib/videoEmbed";
import NewStudentDialog from "./NewStudentDialog";
import {
  AcademyModule,
  IMAGE_TYPES,
  Lesson,
  MAX_IMAGE_BYTES,
  MODULES,
  Track,
  academyDb,
  bucket,
  coverUrl,
  coversBucket,
  read,
  tracksOf,
  useSave,
} from "./shared";

export function Administration({
  lessons,
  tracks,
  banner,
  coversReady,
}: {
  lessons: Lesson[];
  tracks: Track[];
  banner: string | null;
  coversReady: boolean;
}) {
  const [editing, edit] = useState<Lesson | "new" | null>(null);
  const [removing, remove] = useState<Lesson | null>(null);
  const save = useSave();

  return (
    <Tabs defaultValue="aulas">
      <TabsList>
        <TabsTrigger value="aulas">
          <PlayCircle className="mr-1.5 h-4 w-4" /> Aulas
        </TabsTrigger>
        <TabsTrigger value="capas">
          <ImageIcon className="mr-1.5 h-4 w-4" /> Capas e banner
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
                        <span className="flex items-center gap-2 font-medium">
                          {l.title}
                          {l.published === false && (
                            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-400">
                              Rascunho
                            </span>
                          )}
                        </span>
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
      <TabsContent value="capas" className="mt-4">
        <Covers lessons={lessons} tracks={tracks} banner={banner} ready={coversReady} />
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
              trackNames={[...new Set([...tracks.map((t) => t.name), ...lessons.map((x) => x.track)])].sort()}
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
  const [creating, setCreating] = useState(false);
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
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <h3 className="font-semibold">Acesso e início do projeto</h3>
          <p className="text-sm text-muted-foreground">
            Libere as áreas de cada aluno. A data de início define o prazo de cada aula. Quem não é cliente do CRM entra por Novo aluno.
          </p>
        </div>
        <Button onClick={() => setCreating(true)}>
          <UserPlus className="h-4 w-4" /> Novo aluno
        </Button>
      </div>
      <NewStudentDialog open={creating} onOpenChange={setCreating} onCreated={select} />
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
              Durante o teste, somente a área CRM fica disponível. As liberações abaixo valem depois do teste.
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

function LessonEditor({
  lesson: l,
  onDone,
  trackNames,
}: {
  lesson?: Lesson;
  onDone: () => void;
  trackNames: string[];
}) {
  const save = useSave();
  const [module, setModule] = useState<AcademyModule>(l?.module ?? "crm");
  const [section, setSection] = useState(l?.section ?? "");
  const [video, setVideo] = useState(l?.video_url ?? "");
  const [published, setPublished] = useState(l?.published ?? true);
  const embed = toVideoEmbed(video);
  const sections = Object.keys(DASHBOARD_ROUTES)
    .filter((k) => k !== "academy")
    .map((k) => ({ value: k, label: k }));

  function publish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const field = (key: string) => String(data.get(key) || "").trim();
    const file = data.get("pdf") as File | null;
    if (!field("title") || !field("track")) return toast.error("Informe título e módulo.");
    if (video && !embed) return toast.error("Use um link do YouTube, Vimeo ou Panda Video.");
    if (published && !video && !file?.size && !l?.pdf)
      return toast.error("Para publicar, inclua o link do vídeo ou um PDF. Ou desmarque Publicada para salvar como rascunho.");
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
          published,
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
          label="Área"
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
          <Label htmlFor="lesson-track">Módulo (capa na vitrine)</Label>
          <Input id="lesson-track" name="track" required maxLength={120} defaultValue={l?.track} placeholder="Ex.: Boas-vindas" list="academy-track-names" />
          <datalist id="academy-track-names">
            {trackNames.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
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
      <label className="flex items-start gap-2 text-sm">
        <Checkbox checked={published} onCheckedChange={(v) => setPublished(v === true)} className="mt-0.5" />
        <span>
          Publicada
          <span className="block text-xs text-muted-foreground">
            Desmarcada, a aula fica como rascunho e o aluno não vê. Para publicar, precisa de vídeo ou PDF.
          </span>
        </span>
      </label>
      <FormActions
        onCancel={onDone}
        loading={save.isPending}
        submitLabel={l ? "Salvar alterações" : published ? "Publicar aula" : "Salvar rascunho"}
      />
    </form>
  );
}

async function uploadImage(folder: "covers" | "banner", file: File) {
  const ext = IMAGE_TYPES[file.type];
  if (!ext) throw new Error("Use PNG, JPG ou WebP.");
  if (file.size > MAX_IMAGE_BYTES) throw new Error("A imagem pode ter até 5 MB.");
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  return (await read(coversBucket().upload(path, file, { contentType: file.type, cacheControl: "31536000" }))).path;
}

/** Banner da página inicial e capa (2:3) de cada módulo, como na vitrine da Kiwify. */
function Covers({
  lessons,
  tracks,
  banner,
  ready,
}: {
  lessons: Lesson[];
  tracks: Track[];
  banner: string | null;
  ready: boolean;
}) {
  const save = useSave();
  const [busy, setBusy] = useState<string | null>(null);

  async function run(key: string, action: () => Promise<{ error: unknown }>, done: string, old?: string | null) {
    setBusy(key);
    try {
      await save.mutateAsync(action);
      if (old) await coversBucket().remove([old]);
      toast.success(done);
    } catch (e) {
      if (e instanceof Error && /PNG|5 MB/.test(e.message)) toast.error(e.message);
    } finally {
      setBusy(null);
    }
  }

  if (!ready) {
    return (
      <EmptyState
        icon={ImageIcon}
        title="Capas ainda indisponíveis"
        description="O banco deste ambiente ainda não recebeu a atualização das capas da Academy. Avise o administrador."
      />
    );
  }

  const bannerUrl = coverUrl(banner);
  return (
    <div className="space-y-6">
      <section className="space-y-3 rounded-xl border border-border bg-card p-5">
        <div>
          <h3 className="font-semibold">Banner da página inicial</h3>
          <p className="text-sm text-muted-foreground">Imagem larga no formato 3:1, de preferência 2172 x 724 px. PNG, JPG ou WebP até 5 MB.</p>
        </div>
        {bannerUrl ? (
          <img src={bannerUrl} alt="Banner atual" className="aspect-[3/1] w-full max-w-3xl rounded-lg object-cover" />
        ) : (
          <p className="text-sm text-muted-foreground">Sem banner enviado. A Academy usa o banner padrão da Avanzo Digital.</p>
        )}
        <div className="flex flex-wrap gap-2">
          <ImagePicker
            label={bannerUrl ? "Trocar banner" : "Enviar banner"}
            disabled={busy !== null}
            onPick={(file) =>
              run(
                "banner",
                async () => {
                  const path = await uploadImage("banner", file);
                  return academyDb.from("academy_settings").upsert({ id: true, banner: path, updated_at: new Date().toISOString() });
                },
                "Banner atualizado",
                banner,
              )
            }
          />
          {banner && (
            <Button
              variant="outline"
              disabled={busy !== null}
              onClick={() =>
                run(
                  "banner",
                  async () => academyDb.from("academy_settings").upsert({ id: true, banner: null, updated_at: new Date().toISOString() }),
                  "Banner removido",
                  banner,
                )
              }
            >
              Remover banner
            </Button>
          )}
        </div>
      </section>

      {MODULES.map((m) => {
        const groups = tracksOf(m.id, lessons, tracks);
        return (
          <section key={m.id} className="rounded-xl border border-border bg-card">
            <div className="border-b border-border px-4 py-3">
              <h3 className="font-semibold">{m.name}</h3>
              <p className="text-xs text-muted-foreground">
                Capas verticais (2:3), por exemplo 1024 x 1536 px. A ordem define a posição na fileira.
              </p>
            </div>
            {!groups.length ? (
              <p className="px-4 py-4 text-sm text-muted-foreground">Nenhum módulo nesta área ainda. Cadastre uma aula para criar o primeiro.</p>
            ) : (
              <ul className="divide-y divide-border">
                {groups.map((g, i) => {
                  const key = `${m.id}::${g.name}`;
                  const saved = tracks.find((t) => t.module === m.id && t.name === g.name);
                  const url = coverUrl(g.cover);
                  const upsert = (patch: Partial<Track>) =>
                    academyDb.from("academy_tracks").upsert({
                      module: m.id,
                      name: g.name,
                      cover: saved?.cover ?? null,
                      position: saved?.position ?? i + 1,
                      ...patch,
                      updated_at: new Date().toISOString(),
                    });
                  return (
                    <li key={key} className="flex flex-wrap items-center gap-4 px-4 py-3 text-sm">
                      <div className="flex aspect-[2/3] w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted">
                        {url ? (
                          <img src={url} alt={`Capa de ${g.name}`} className="h-full w-full object-cover" />
                        ) : (
                          <ImageIcon className="h-5 w-5 text-muted-foreground" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{g.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {g.lessons.length} {g.lessons.length === 1 ? "aula" : "aulas"}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Label htmlFor={`ordem-${key}`} className="text-xs text-muted-foreground">
                          Ordem
                        </Label>
                        <Input
                          id={`ordem-${key}`}
                          type="number"
                          min="0"
                          className="h-9 w-20"
                          defaultValue={saved?.position ?? i + 1}
                          disabled={busy !== null}
                          onBlur={(e) => {
                            const position = Math.max(0, Number(e.currentTarget.value || 0));
                            if (saved && saved.position === position) return;
                            void run(key, async () => upsert({ position }), "Ordem salva");
                          }}
                        />
                      </div>
                      <ImagePicker
                        label={url ? "Trocar capa" : "Enviar capa"}
                        disabled={busy !== null}
                        onPick={(file) =>
                          run(key, async () => upsert({ cover: await uploadImage("covers", file) }), "Capa salva", saved?.cover)
                        }
                      />
                      {saved?.cover && (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Remover capa de ${g.name}`}
                          disabled={busy !== null}
                          onClick={() => run(key, async () => upsert({ cover: null }), "Capa removida", saved.cover)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

function ImagePicker({ label, disabled, onPick }: { label: string; disabled?: boolean; onPick: (file: File) => void }) {
  return (
    <Button variant="outline" size="sm" disabled={disabled} asChild>
      <label className={cn("cursor-pointer", disabled && "pointer-events-none")}>
        <ImagePlus className="h-4 w-4" /> {label}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          disabled={disabled}
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (!file) return;
            if (!IMAGE_TYPES[file.type]) return toast.error("Use PNG, JPG ou WebP.");
            if (file.size > MAX_IMAGE_BYTES) return toast.error("A imagem pode ter até 5 MB.");
            onPick(file);
          }}
        />
      </label>
    </Button>
  );
}
