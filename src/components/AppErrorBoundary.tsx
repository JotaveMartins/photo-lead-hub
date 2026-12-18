import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { AlertTriangle } from "lucide-react";

// Depois de uma nova publicação, abas abertas podem pedir um arquivo de tela que não existe mais.
// Nesse caso recarregamos a página uma vez, sem mostrar erro para o usuário.
const RELOAD_KEY = "avanzo:chunk-reload";

export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? `${error.name} ${error.message}` : String(error ?? "");
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError|Loading chunk [\w-]+ failed/i.test(message);
}

type Props = { children: ReactNode; resetKey?: string };
type State = { error: Error | null };

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (isChunkLoadError(error) && typeof window !== "undefined") {
      const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
      if (Date.now() - last > 60_000) {
        sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
        window.location.reload();
        return;
      }
    }
    console.error("Erro na tela:", error, info.componentStack);
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="flex min-h-[50vh] flex-col items-center justify-center gap-4 p-6 text-center">
        <AlertTriangle className="h-10 w-10 text-destructive" />
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">Algo deu errado nesta tela</h2>
          <p className="max-w-md text-sm text-muted-foreground">
            Seus dados estão salvos. Tente recarregar a página. Se o problema continuar, fale com o suporte.
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => window.location.reload()}>Recarregar página</Button>
          <Button variant="outline" onClick={() => this.setState({ error: null })}>Tentar de novo</Button>
        </div>
      </div>
    );
  }
}
