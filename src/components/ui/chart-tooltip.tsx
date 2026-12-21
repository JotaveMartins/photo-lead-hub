import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Tooltip padrão dos gráficos (recharts). Referência visual: gráfico diário do
 * dashboard de desempenho do cliente. Uso: <Tooltip {...chartTooltipProps} formatter={...} />
 * Ver AGENTS.md, seção "Padrões de UI".
 */
export const chartTooltipProps = {
  contentStyle: {
    background: "hsl(var(--popover))",
    border: "1px solid hsl(var(--border))",
    borderRadius: 8,
    fontSize: 12,
    color: "hsl(var(--popover-foreground))",
  },
  labelStyle: { color: "hsl(var(--popover-foreground))", fontWeight: 600 },
  cursor: { fill: "hsl(var(--muted) / 0.4)" },
} as const;

/** Caixa para tooltips com conteúdo próprio (prop content do recharts), com o mesmo visual do padrão. */
export function ChartTooltipBox({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md", className)}
      {...props}
    />
  );
}
