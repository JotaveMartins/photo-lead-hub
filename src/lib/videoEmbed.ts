export type VideoProvider = "youtube" | "vimeo" | "panda";
export type VideoEmbed = { provider: VideoProvider; src: string };

const YOUTUBE_ID = /^[A-Za-z0-9_-]{6,20}$/;

/**
 * Converte o link colado pelo admin no endereço do player embutido.
 * Aceita só YouTube, Vimeo e Panda Video em https; qualquer outro link volta null.
 */
export function toVideoEmbed(raw: string | null | undefined): VideoEmbed | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase().replace(/^www\.|^m\./, "");
  const parts = url.pathname.split("/").filter(Boolean);

  if (host === "youtu.be" || host === "youtube.com" || host === "youtube-nocookie.com") {
    const id =
      host === "youtu.be"
        ? parts[0]
        : parts[0] === "watch"
          ? url.searchParams.get("v")
          : ["embed", "shorts", "live", "v"].includes(parts[0] ?? "")
            ? parts[1]
            : null;
    if (!id || !YOUTUBE_ID.test(id)) return null;
    return { provider: "youtube", src: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1` };
  }

  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const ids = parts.filter((p) => /^\d+$/.test(p));
    const id = ids[0];
    if (!id) return null;
    const afterId = parts[parts.indexOf(id) + 1];
    const hash = url.searchParams.get("h") || (afterId && /^[a-f0-9]{6,}$/i.test(afterId) ? afterId : null);
    return { provider: "vimeo", src: `https://player.vimeo.com/video/${id}${hash ? `?h=${hash}` : ""}` };
  }

  if (host.endsWith(".pandavideo.com.br") || host.endsWith(".pandavideo.com")) {
    const id = url.searchParams.get("v");
    if (!id || !/^[A-Za-z0-9-]{8,64}$/.test(id)) return null;
    return { provider: "panda", src: `https://${url.hostname}/embed/?v=${id}` };
  }

  return null;
}

export const VIDEO_PROVIDER_LABEL: Record<VideoProvider, string> = {
  youtube: "YouTube",
  vimeo: "Vimeo",
  panda: "Panda Video",
};
