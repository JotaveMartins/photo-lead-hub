// Regras de padrão visual (npm run lint:ui). Separado do eslint principal para
// funcionar como portão: precisa passar sem erros antes de todo commit.
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import avanzoUi from "./eslint-rules/avanzo-ui.js";
import legado from "./eslint-rules/ui-legado.json" with { type: "json" };

const regras = {
  "avanzo-ui/no-native-title": "error",
  "avanzo-ui/recharts-tooltip-padrao": "error",
  "no-restricted-globals": [
    "error",
    { name: "confirm", message: "Use AlertDialog (ver AGENTS.md, Padrões de UI)." },
    { name: "alert", message: "Use toast do sonner (ver AGENTS.md, Padrões de UI)." },
  ],
  "no-restricted-properties": [
    "error",
    { object: "window", property: "confirm", message: "Use AlertDialog (ver AGENTS.md, Padrões de UI)." },
    { object: "window", property: "alert", message: "Use toast do sonner (ver AGENTS.md, Padrões de UI)." },
  ],
};

export default tseslint.config(
  { ignores: ["dist", "node_modules", "supabase", "src/test", "**/*.test.*"] },
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    // react-hooks e @typescript-eslint só para reconhecer os comentários eslint-disable existentes.
    plugins: { "avanzo-ui": avanzoUi, "react-hooks": reactHooks, "@typescript-eslint": tseslint.plugin },
    linterOptions: { reportUnusedDisableDirectives: "off" },
    rules: regras,
  },
  // Telas antigas que ainda têm desvios: avisam, mas não bloqueiam. Código novo bloqueia.
  // Nunca acrescente arquivos aqui; ao corrigir um arquivo, tire-o da lista.
  ...Object.entries(legado).map(([regra, arquivos]) => ({
    files: arquivos,
    rules: { [regra]: regra.startsWith("no-restricted") ? regras[regra].map((v, i) => (i === 0 ? "warn" : v)) : "warn" },
  })),
);
