import { supabase } from "@/integrations/supabase/client";
import { toWhatsappJpeg } from "@/lib/imageOptimize";

/** Igual ao limite do banco (services_fotos_max). */
export const MAX_PRODUCT_PHOTOS = 4;

/** Foto no formulário: já salva (url) ou escolhida agora (file, com prévia local). */
export type ProductPhoto = { url: string; file?: File };

/**
 * Envia as fotos novas e devolve as URLs públicas na ordem do formulário.
 * Usa o bucket ai-files, o mesmo dos arquivos da IA: o WhatsApp precisa de um link público.
 * Fotos retiradas do produto continuam no bucket, porque o Inbox mostra as que já foram enviadas.
 */
export const uploadProductPhotos = (photos: ProductPhoto[]): Promise<string[]> =>
  Promise.all(
    photos.map(async ({ url, file }) => {
      if (!file) return url;
      const path = `${crypto.randomUUID()}.jpg`;
      const bucket = supabase.storage.from("ai-files");
      const { error } = await bucket.upload(path, await toWhatsappJpeg(file), { contentType: "image/jpeg" });
      if (error) throw error;
      return bucket.getPublicUrl(path).data.publicUrl;
    }),
  );
