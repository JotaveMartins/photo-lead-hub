// Portão de padrão visual: roda as regras de eslint.ui.config.js (AGENTS.md, Padrões de UI)
// junto com os testes, para que nenhum desvio novo passe sem ser visto.
import { describe, it, expect } from "vitest";
import { ESLint } from "eslint";
import path from "node:path";
import fs from "node:fs";

const raiz = path.resolve(__dirname, "../..");
const eslint = new ESLint({ cwd: raiz, overrideConfigFile: path.join(raiz, "eslint.ui.config.js") });

async function erros(codigo: string) {
  const [r] = await eslint.lintText(codigo, { filePath: path.join(raiz, "src/pages/__exemplo.tsx") });
  return r.messages.filter((m) => m.severity === 2).map((m) => m.ruleId);
}

describe("padrões de UI", () => {
  it("bloqueia o tooltip nativo do navegador", async () => {
    expect(await erros(`export const A = () => <span title="Valor">x</span>;`)).toEqual(["avanzo-ui/no-native-title"]);
    expect(await erros(`export const A = () => <iframe title="Prévia" />;`)).toEqual([]);
  });

  it("exige o tooltip padrão nos gráficos", async () => {
    const semPadrao = `import { Tooltip } from "recharts";\nexport const A = () => <Tooltip contentStyle={{ background: "#000" }} />;`;
    expect(await erros(semPadrao)).toContain("avanzo-ui/recharts-tooltip-padrao");
    const padrao = `import { Tooltip } from "recharts";\nimport { chartTooltipProps } from "@/components/ui/chart-tooltip";\nexport const A = () => <Tooltip {...chartTooltipProps} formatter={(v) => v} />;`;
    expect(await erros(padrao)).toEqual([]);
  });

  it("bloqueia confirm e alert do navegador", async () => {
    expect(await erros(`export const f = () => window.confirm("Excluir?");`)).toEqual(["no-restricted-properties"]);
    expect(await erros(`export const f = () => alert("ok");`)).toEqual(["no-restricted-globals"]);
  });

  it("o código atual não tem desvios novos", async () => {
    // lintText arquivo a arquivo: lintFiles não funciona no ambiente jsdom dos testes.
    const arquivos = (fs.readdirSync(path.join(raiz, "src"), { recursive: true }) as string[])
      .filter((f) => /\.tsx?$/.test(f))
      .map((f) => path.join(raiz, "src", f));
    const resultados = [];
    for (const f of arquivos) {
      if (await eslint.isPathIgnored(f)) continue;
      resultados.push(...(await eslint.lintText(fs.readFileSync(f, "utf8"), { filePath: f })));
    }
    const novos = resultados.flatMap((r) =>
      r.messages.filter((m) => m.severity === 2).map((m) => `${path.relative(raiz, r.filePath)}:${m.line} ${m.message}`),
    );
    expect(novos).toEqual([]);
  }, 60_000);
});
