import { describe, expect, it } from "vitest";
import { attributionForChannel, PAID_TRAFFIC_SUBCHANNELS } from "@/lib/leadOrigins";

describe("canal, subcanal e campanha", () => {
  it("Tráfego Pago aceita Meta Ads como subcanal e guarda a campanha separada", () => {
    expect(attributionForChannel("Tráfego Pago", "Meta Ads", "  Natal Meta  ")).toEqual({
      subcanal: "Meta Ads",
      campanha: "Natal Meta",
    });
  });

  it("Tráfego Pago aceita Google Ads como subcanal sem confundir com o canal Google", () => {
    expect(PAID_TRAFFIC_SUBCHANNELS).toEqual(["Meta Ads", "Google Ads"]);
    expect(attributionForChannel("Tráfego Pago", "Google Ads", "Pesquisa Natal")).toEqual({
      subcanal: "Google Ads",
      campanha: "Pesquisa Natal",
    });
  });

  it("ao trocar para um canal sem subcanal, limpa subcanal e campanha", () => {
    expect(attributionForChannel("Indicação", "Meta Ads", "Campanha antiga")).toEqual({
      subcanal: null,
      campanha: null,
    });
  });
});
