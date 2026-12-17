/**
 * Importa para o Studio IA um carrossel já renderizado fora do CRM (produção automática de conteúdo da Avanzo).
 * Cada lâmina vira uma foto do projeto e um slide "single_full", então o carrossel abre no editor do Studio
 * e segue o fluxo normal de revisão, agendamento e publicação. Nada é agendado nem publicado aqui.
 * Testado em src/test/studioImportCarousel.test.ts.
 */

export const PHOTO_BUCKET = "project-photos";
export const MAX_SLIDES = 10;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const IMPORT_MARKER = "Importado da produção automática de conteúdo";

interface Db {
  from(table: string): any;
  rpc(fn: string, args: Record<string, unknown>): any;
  storage: { from(bucket: string): any };
}

export class ImportError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Aceita a chave da API do CRM (a mesma da criação de usuários), comparada em tempo constante. */
export function apiKeyValid(provided: string, accepted: Array<string | undefined>) {
  if (!provided) return false;
  return accepted.some((key) => {
    if (!key) return false;
    const a = new TextEncoder().encode(provided);
    const b = new TextEncoder().encode(key);
    let diff = a.length ^ b.length;
    for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
    return diff === 0;
  });
}

/** Só contas administradoras (a própria Avanzo) recebem importação, nunca a conta de um cliente. */
export async function resolveTargetUser(db: Db, email: unknown): Promise<string> {
  const clean = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) throw new ImportError(400, 'Campo "email" inválido');
  const { data: profile, error } = await db.from("profiles").select("user_id").ilike("email", clean).maybeSingle();
  if (error) throw error;
  if (!profile?.user_id) throw new ImportError(404, "Conta não encontrada");
  const { data: isAdmin, error: roleError } = await db.rpc("has_role", { _user_id: profile.user_id, _role: "admin" });
  if (roleError) throw roleError;
  if (isAdmin !== true) throw new ImportError(403, "A importação só é permitida em contas administradoras");
  return profile.user_id;
}

export async function createImport(db: Db, input: { email: unknown; projeto: unknown; legenda: unknown }) {
  const userId = await resolveTargetUser(db, input.email);
  const nome = typeof input.projeto === "string" ? input.projeto.trim() : "";
  if (!nome || nome.length > 120) throw new ImportError(400, 'Campo "projeto" é obrigatório (até 120 caracteres)');
  const legenda = typeof input.legenda === "string" ? input.legenda.slice(0, 2200) : "";

  const { data: project, error } = await db.from("projects")
    .insert({ user_id: userId, nome, descricao: IMPORT_MARKER, tipo_ensaio: "Outro", status: "Rascunho" })
    .select("id").single();
  if (error) throw error;
  const { data: carousel, error: carouselError } = await db.from("carousels")
    .insert({ project_id: project.id, user_id: userId, titulo: nome, legenda, status: "Gerado" })
    .select("id").single();
  if (carouselError) throw carouselError;
  return { project_id: project.id as string, carousel_id: carousel.id as string };
}

export function decodeImage(base64: unknown): { bytes: Uint8Array; mime: "image/jpeg" | "image/png"; ext: "jpg" | "png" } {
  if (typeof base64 !== "string" || !base64) throw new ImportError(400, 'Campo "imagem_base64" é obrigatório');
  const clean = base64.replace(/^data:image\/[a-z]+;base64,/, "");
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(clean), (c) => c.charCodeAt(0));
  } catch {
    throw new ImportError(400, "Imagem em base64 inválida");
  }
  if (bytes.length > MAX_IMAGE_BYTES) throw new ImportError(413, "Imagem acima de 8 MB");
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { bytes, mime: "image/jpeg", ext: "jpg" };
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return { bytes, mime: "image/png", ext: "png" };
  throw new ImportError(415, "Só JPEG ou PNG");
}

export async function addSlide(db: Db, input: { carousel_id: unknown; ordem: unknown; imagem_base64: unknown; nome?: unknown }) {
  const carouselId = typeof input.carousel_id === "string" ? input.carousel_id : "";
  const ordem = Number(input.ordem);
  if (!/^[0-9a-f-]{36}$/i.test(carouselId)) throw new ImportError(400, 'Campo "carousel_id" inválido');
  if (!Number.isInteger(ordem) || ordem < 1 || ordem > MAX_SLIDES) throw new ImportError(400, `Campo "ordem" deve ir de 1 a ${MAX_SLIDES}`);
  const image = decodeImage(input.imagem_base64);

  const { data: carousel, error } = await db.from("carousels").select("id, user_id, project_id").eq("id", carouselId).maybeSingle();
  if (error) throw error;
  if (!carousel) throw new ImportError(404, "Carrossel não encontrado");
  const { data: project, error: projectError } = await db.from("projects").select("descricao").eq("id", carousel.project_id).maybeSingle();
  if (projectError) throw projectError;
  if (project?.descricao !== IMPORT_MARKER) throw new ImportError(403, "Só carrosséis criados por esta importação recebem lâminas");
  const { data: existing } = await db.from("carousel_slides").select("id").eq("carousel_id", carouselId).eq("slide_order", ordem).maybeSingle();
  if (existing) throw new ImportError(409, `A lâmina ${ordem} já foi enviada`);

  const path = `${carousel.user_id}/${carousel.project_id}/${crypto.randomUUID()}.${image.ext}`;
  const { error: upErr } = await db.storage.from(PHOTO_BUCKET).upload(path, image.bytes, { contentType: image.mime, upsert: false });
  if (upErr) throw upErr;
  const nome = typeof input.nome === "string" && input.nome ? input.nome.slice(0, 120) : `lamina-${ordem}.${image.ext}`;
  const { data: photo, error: photoError } = await db.from("photos").insert({
    project_id: carousel.project_id, user_id: carousel.user_id, image_url: path, storage_path: path,
    filename: nome, width: 1080, height: 1350, orientation: "portrait", upload_order: ordem - 1,
  }).select("id").single();
  if (photoError) throw photoError;
  const { data: slide, error: slideError } = await db.from("carousel_slides").insert({
    carousel_id: carouselId, user_id: carousel.user_id, slide_order: ordem, layout_type: "single_full",
  }).select("id").single();
  if (slideError) throw slideError;
  const { error: spError } = await db.from("slide_photos").insert({
    slide_id: slide.id, photo_id: photo.id, user_id: carousel.user_id, position: 0, focus_x: 50, focus_y: 50,
  });
  if (spError) throw spError;
  return { slide_id: slide.id as string, photo_id: photo.id as string };
}
