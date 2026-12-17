import { describe, expect, it } from "vitest";
import { addSlide, apiKeyValid, createImport, decodeImage, IMPORT_MARKER, ImportError } from "../../supabase/functions/studio-import-carousel/logic";

const JPEG = btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0, 1, 2, 3));
const PNG = btoa(String.fromCharCode(0x89, 0x50, 0x4e, 0x47, 1, 2, 3));
const CAROUSEL = "11111111-2222-3333-4444-555555555555";

function fakeDb(opts: { admin?: boolean; profile?: boolean; marker?: string; existingSlide?: boolean } = {}) {
  const inserts: Record<string, any[]> = {};
  const uploads: any[] = [];
  const db = {
    rpc: async () => ({ data: opts.admin ?? true, error: null }),
    storage: { from: () => ({ upload: async (path: string, _b: unknown, o: unknown) => { uploads.push({ path, o }); return { error: null }; } }) },
    from(table: string) {
      const chain: any = {
        select: () => chain, eq: () => chain, ilike: () => chain,
        insert: (row: any) => { (inserts[table] ??= []).push(row); chain._row = row; return Object.assign(Promise.resolve({ error: null }), chain); },
        single: async () => ({ data: { id: `${table}-id` }, error: null }),
        maybeSingle: async () => {
          if (table === "profiles") return { data: opts.profile === false ? null : { user_id: "owner" }, error: null };
          if (table === "carousels") return { data: { id: CAROUSEL, user_id: "owner", project_id: "proj" }, error: null };
          if (table === "projects") return { data: { descricao: opts.marker ?? IMPORT_MARKER }, error: null };
          if (table === "carousel_slides") return { data: opts.existingSlide ? { id: "s" } : null, error: null };
          return { data: null, error: null };
        },
      };
      return chain;
    },
  };
  return { db, inserts, uploads };
}

describe("studio-import-carousel", () => {
  it("accepts only the configured API keys", () => {
    expect(apiKeyValid("k1", ["k1", undefined])).toBe(true);
    expect(apiKeyValid("k2", ["k1", undefined])).toBe(false);
    expect(apiKeyValid("", [""])).toBe(false);
  });

  it("creates a project and carousel only in an admin account", async () => {
    const { db, inserts } = fakeDb();
    expect(await createImport(db, { email: "Avanzo@Exemplo.com", projeto: "04/01 Onde a venda trava", legenda: "Legenda" }))
      .toEqual({ project_id: "projects-id", carousel_id: "carousels-id" });
    expect(inserts.projects[0]).toMatchObject({ user_id: "owner", descricao: IMPORT_MARKER });
    expect(inserts.carousels[0]).toMatchObject({ user_id: "owner", legenda: "Legenda", status: "Gerado" });
  });

  it("refuses client accounts and unknown e-mails", async () => {
    await expect(createImport(fakeDb({ admin: false }).db, { email: "cliente@x.com", projeto: "p", legenda: "" })).rejects.toMatchObject({ status: 403 });
    await expect(createImport(fakeDb({ profile: false }).db, { email: "nao@x.com", projeto: "p", legenda: "" })).rejects.toMatchObject({ status: 404 });
  });

  it("adds each slide as a full photo slide, never scheduling a post", async () => {
    const { db, inserts, uploads } = fakeDb();
    await addSlide(db, { carousel_id: CAROUSEL, ordem: 2, imagem_base64: PNG });
    expect(uploads[0].path).toMatch(/^owner\/proj\/.+\.png$/);
    expect(inserts.photos[0]).toMatchObject({ project_id: "proj", user_id: "owner", width: 1080, height: 1350 });
    expect(inserts.carousel_slides[0]).toMatchObject({ slide_order: 2, layout_type: "single_full" });
    expect(inserts.slide_photos[0]).toMatchObject({ position: 0 });
    expect(inserts.scheduled_posts).toBeUndefined();
  });

  it("only touches carousels created by the import and never duplicates a slide", async () => {
    await expect(addSlide(fakeDb({ marker: "Projeto do cliente" }).db, { carousel_id: CAROUSEL, ordem: 1, imagem_base64: JPEG })).rejects.toMatchObject({ status: 403 });
    await expect(addSlide(fakeDb({ existingSlide: true }).db, { carousel_id: CAROUSEL, ordem: 1, imagem_base64: JPEG })).rejects.toMatchObject({ status: 409 });
  });

  it("accepts only JPEG or PNG", () => {
    expect(decodeImage(JPEG).mime).toBe("image/jpeg");
    expect(() => decodeImage(btoa("GIF89a"))).toThrow(ImportError);
  });
});
