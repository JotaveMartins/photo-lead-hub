import { describe, expect, it } from "vitest";
import { toVideoEmbed } from "@/lib/videoEmbed";

describe("toVideoEmbed", () => {
  it.each([
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1"],
    ["https://youtu.be/dQw4w9WgXcQ", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1"],
    ["https://youtube.com/shorts/dQw4w9WgXcQ", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1"],
    ["https://vimeo.com/76979871", "https://player.vimeo.com/video/76979871"],
    ["https://vimeo.com/76979871/8272103f6e", "https://player.vimeo.com/video/76979871?h=8272103f6e"],
    ["https://player.vimeo.com/video/76979871?h=abc123def", "https://player.vimeo.com/video/76979871?h=abc123def"],
    [
      "https://player-vz-7b6cf9e4-8bf.tv.pandavideo.com.br/embed/?v=0b3c4f9a-1d2e-4f5a-9b8c-7d6e5f4a3b2c",
      "https://player-vz-7b6cf9e4-8bf.tv.pandavideo.com.br/embed/?v=0b3c4f9a-1d2e-4f5a-9b8c-7d6e5f4a3b2c",
    ],
  ])("aceita %s", (input, src) => {
    expect(toVideoEmbed(input)?.src).toBe(src);
  });

  it.each([
    "http://youtu.be/dQw4w9WgXcQ",
    "https://evil.com/watch?v=dQw4w9WgXcQ",
    "https://pandavideo.com.br.evil.com/embed/?v=0b3c4f9a-1d2e",
    "javascript:alert(1)",
    "https://vimeo.com/channels/staffpicks",
    "",
  ])("recusa %s", (input) => {
    expect(toVideoEmbed(input)).toBeNull();
  });
});
