// Regras de padrão visual do Avanzo (ver AGENTS.md, seção "Padrões de UI").
// Bloqueiam desvios já conhecidos para que todo agente siga os mesmos componentes.

const TOOLTIP_STYLE_PROPS = new Set(["contentStyle", "wrapperStyle"]);
// Elementos em que o atributo title não é tooltip (acessibilidade) e continua permitido.
const TITLE_PERMITIDO = new Set(["iframe", "abbr", "svg", "title"]);

const noNativeTitle = {
  meta: {
    type: "suggestion",
    docs: { description: "Proíbe o title nativo (tooltip do navegador) em elementos HTML." },
    messages: {
      title:
        "Tooltip nativo do navegador (atributo title) fora do padrão. Use <Tooltip> de @/components/ui/tooltip (ver AGENTS.md, Padrões de UI).",
    },
    schema: [],
  },
  create(context) {
    return {
      JSXAttribute(node) {
        if (node.name?.type !== "JSXIdentifier" || node.name.name !== "title") return;
        const el = node.parent?.name;
        if (!el || el.type !== "JSXIdentifier") return;
        const tag = el.name;
        if (!/^[a-z]/.test(tag) || TITLE_PERMITIDO.has(tag)) return;
        context.report({ node, messageId: "title" });
      },
    };
  },
};

const rechartsTooltipPadrao = {
  meta: {
    type: "suggestion",
    docs: { description: "Exige o tooltip padrão nos gráficos recharts." },
    messages: {
      semPadrao:
        "Tooltip de gráfico fora do padrão. Use <Tooltip {...chartTooltipProps} /> de @/components/ui/chart-tooltip (ver AGENTS.md, Padrões de UI).",
      estilo:
        "Estilo manual ({{prop}}) no tooltip do gráfico. O visual vem de chartTooltipProps (@/components/ui/chart-tooltip); para conteúdo próprio use ChartTooltipBox.",
    },
    schema: [],
  },
  create(context) {
    const nomes = new Set();
    return {
      ImportDeclaration(node) {
        if (node.source.value !== "recharts") return;
        for (const s of node.specifiers) {
          if (s.type === "ImportSpecifier" && s.imported.name === "Tooltip") nomes.add(s.local.name);
        }
      },
      JSXOpeningElement(node) {
        if (node.name.type !== "JSXIdentifier" || !nomes.has(node.name.name)) return;
        let temSpread = false;
        let temContent = false;
        for (const a of node.attributes) {
          if (a.type === "JSXSpreadAttribute") {
            const src = context.sourceCode ?? context.getSourceCode();
            if (/chartTooltipProps/.test(src.getText(a.argument))) temSpread = true;
            continue;
          }
          const nome = a.name?.name;
          if (nome === "content") temContent = true;
          if (TOOLTIP_STYLE_PROPS.has(nome)) context.report({ node: a, messageId: "estilo", data: { prop: nome } });
        }
        if (!temSpread && !temContent) context.report({ node, messageId: "semPadrao" });
      },
    };
  },
};

export default {
  meta: { name: "avanzo-ui" },
  rules: {
    "no-native-title": noNativeTitle,
    "recharts-tooltip-padrao": rechartsTooltipPadrao,
  },
};
