import { describe, expect, it } from "vitest";
import { cancelSchedule, IMPORT_MARKER, parseWhen, scheduleImport, scheduleStatus } from "../../supabase/functions/studio-import-carousel/logic";

const CAROUSEL = "11111111-2222-3333-4444-555555555555";
const POST = "99999999-2222-3333-4444-555555555555";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2]);
const NOW = Date.parse("2027-01-01T12:00:00Z");

function fakeDb(opts: { marker?: string; bytes?: Uint8Array; account?: boolean; current?: { id: string; status: string } | null; postStatus?: string } = {}) {
  const calls: Record<string, any[]> = {};
  const uploads: string[] = [];
  const db = {
    rpc: async () => ({ data: true, error: null }),
    storage: {
      from: (bucket: string) => ({
        download: async () => ({ data: { arrayBuffer: async () => (opts.bytes ?? JPEG).buffer }, error: null }),
        upload: async (path: string) => { uploads.push(`${bucket}:${path}`); return { error: null }; },
      }),
    },
    from(table: string) {
      const chain: any = {
        _op: "select",
        select: () => chain, eq: () => chain, in: () => chain, order: () => chain, limit: () => chain,
        insert: (row: any) => { (calls[`${table}.insert`] ??= []).push(row); return chain; },
        update: (row: any) => { (calls[`${table}.update`] ??= []).push(row); chain._op = "update"; return chain; },
        single: async () => ({ data: { id: `${table}-new` }, error: null }),
        then: (res: any) => {
          if (table === "carousel_slides" && chain._op === "select") return res({ data: [{ id: "s1", slide_order: 1 }, { id: "s2", slide_order: 2 }], error: null });
          return res({ error: null });
        },
        maybeSingle: async () => {
          if (table === "carousels") return { data: { id: CAROUSEL, user_id: "owner", project_id: "proj" }, error: null };
          if (table === "projects") return { data: { descricao: opts.marker ?? IMPORT_MARKER }, error: null };
          if (table === "slide_photos") return { data: { photo_id: "p" }, error: null };
          if (table === "photos") return { data: { storage_path: "owner/proj/a.jpg" }, error: null };
          if (table === "social_accounts") return { data: opts.account === false ? null : { id: "acc", username: "avanzo.digital" }, error: null };
          if (table === "scheduled_posts") {
            if (opts.postStatus) return { data: { id: POST, carousel_id: CAROUSEL, status: opts.postStatus, scheduled_at: "x", published_at: null, instagram_permalink: null, last_error: null }, error: null };
            return { data: opts.current ?? null, error: null };
          }
          return { data: null, error: null };
        },
      };
      return chain;
    },
  };
  return { db, calls, uploads };
}

describe("agendamento pela Gestão Interna", () => {
  it("valida a data do agendamento", () => {
    expect(() => parseWhen("amanhã", NOW)).toThrow();
    expect(() => parseWhen("2027-01-01T12:01:00Z", NOW)).toThrow(/5 minutos/);
    expect(() => parseWhen("2027-06-01T12:00:00Z", NOW)).toThrow(/75 dias/);
    expect(parseWhen("2027-01-04T11:00:00-03:00", NOW)).toBe("2027-01-04T14:00:00.000Z");
  });

  it("prepara as imagens finais e cria o post agendado no Instagram conectado", async () => {
    const { db, calls, uploads } = fakeDb();
    const out = await scheduleImport(db, { carousel_id: CAROUSEL, quando: "2027-01-04T11:00:00-03:00", legenda: "Nova legenda" }, NOW);
    expect(out).toEqual({ post_id: "scheduled_posts-new", scheduled_at: "2027-01-04T14:00:00.000Z", instagram: "avanzo.digital" });
    expect(uploads).toEqual([`carousel-renders:owner/${CAROUSEL}/hub-01.jpg`, `carousel-renders:owner/${CAROUSEL}/hub-02.jpg`]);
    expect(calls["carousels.update"][0].rendered_slides).toHaveLength(2);
    expect(calls["carousels.update"][0].legenda).toBe("Nova legenda");
    expect(calls["scheduled_posts.insert"][0]).toMatchObject({ user_id: "owner", social_account_id: "acc", status: "agendado" });
  });

  it("remarca em vez de duplicar quando já existe agendamento", async () => {
    const { db, calls } = fakeDb({ current: { id: POST, status: "agendado" } });
    const out = await scheduleImport(db, { carousel_id: CAROUSEL, quando: "2027-01-04T11:00:00-03:00" }, NOW);
    expect(out.post_id).toBe(POST);
    expect(calls["scheduled_posts.insert"]).toBeUndefined();
    expect(calls["scheduled_posts.update"][0]).toMatchObject({ status: "agendado", attempts: 0 });
  });

  it("recusa carrosséis de fora da importação, PNG, já publicados e conta sem Instagram", async () => {
    const quando = "2027-01-04T11:00:00-03:00";
    await expect(scheduleImport(fakeDb({ marker: "Projeto de cliente" }).db, { carousel_id: CAROUSEL, quando }, NOW)).rejects.toMatchObject({ status: 403 });
    await expect(scheduleImport(fakeDb({ bytes: PNG }).db, { carousel_id: CAROUSEL, quando }, NOW)).rejects.toMatchObject({ status: 415 });
    await expect(scheduleImport(fakeDb({ current: { id: POST, status: "publicado" } }).db, { carousel_id: CAROUSEL, quando }, NOW)).rejects.toMatchObject({ status: 409 });
    await expect(scheduleImport(fakeDb({ account: false }).db, { carousel_id: CAROUSEL, quando }, NOW)).rejects.toMatchObject({ status: 409 });
  });

  it("cancela só o que ainda não foi publicado e informa o status", async () => {
    const ok = fakeDb({ postStatus: "agendado" });
    expect(await cancelSchedule(ok.db, { post_id: POST })).toEqual({ post_id: POST, status: "cancelado" });
    await expect(cancelSchedule(fakeDb({ postStatus: "publicado" }).db, { post_id: POST })).rejects.toMatchObject({ status: 409 });
    expect(await scheduleStatus(fakeDb({ postStatus: "publicado" }).db, { post_id: POST })).toMatchObject({ status: "publicado" });
    await expect(scheduleStatus(fakeDb({ postStatus: "agendado", marker: "outro" }).db, { post_id: POST })).rejects.toMatchObject({ status: 403 });
  });
});
