import { describe, expect, it } from "vitest";
import { billingSuffix, segmentLabel, showsEntregas } from "@/lib/businessSegments";

describe("segmento do negócio", () => {
  it("contas sem segmento continuam vendo Entregas", () => {
    expect(showsEntregas(null, null)).toBe(true);
  });
  it("fotografia vê Entregas por padrão; outros segmentos não", () => {
    expect(showsEntregas("fotografia", null)).toBe(true);
    expect(showsEntregas("cabines", null)).toBe(false);
  });
  it("a escolha explícita vale sobre o padrão do segmento", () => {
    expect(showsEntregas("cabines", true)).toBe(true);
    expect(showsEntregas("fotografia", false)).toBe(false);
  });
  it("rótulos", () => {
    expect(segmentLabel("som_luz")).toBe("Som, luz e estrutura");
    expect(segmentLabel("x")).toBeNull();
    expect(billingSuffix("hora")).toBe(" / hora");
    expect(billingSuffix("evento")).toBe("");
  });
});
