import { useState } from "react";
import { Trash2, RotateCcw, X, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger,
} from "@/components/ui/sheet";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

interface TrashItem {
  id: string;
  label: string;
  sublabel?: string;
  deleted_at: string;
}

interface GenericTrashBinProps {
  items: TrashItem[];
  onRestore: (id: string) => void;
  /** Omitir para esconder a exclusão permanente. */
  onPermanentDelete?: (id: string) => void;
  isRestoring?: boolean;
  /** A consulta dos excluídos falhou. */
  isError?: boolean;
  onRetry?: () => void;
  title?: string;
  entityName?: string;
}

const GenericTrashBin = ({
  items,
  onRestore,
  onPermanentDelete,
  isRestoring,
  isError,
  onRetry,
  title = "Lixeira",
  entityName = "item",
}: GenericTrashBinProps) => {
  const [deletingId, setDeletingId] = useState<string | null>(null);

  return (
    <>
      <Sheet>
        <Tooltip>
          <TooltipTrigger asChild>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-10 w-10 text-muted-foreground hover:text-foreground relative"
                aria-label={title}
              >
                <Trash2 className="w-4 h-4" />
                {items.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-muted-foreground/60 text-background rounded-full text-[10px] font-bold flex items-center justify-center">
                    {items.length}
                  </span>
                )}
              </Button>
            </SheetTrigger>
          </TooltipTrigger>
          <TooltipContent>{title}</TooltipContent>
        </Tooltip>
        <SheetContent className="w-full sm:max-w-md bg-card border-border">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2 text-foreground">
              <Trash2 className="w-5 h-5 text-muted-foreground" />
              {title}
            </SheetTitle>
          </SheetHeader>

          <div className="mt-4 space-y-2 overflow-y-auto max-h-[calc(100vh-120px)]">
            {isError ? (
              <ErrorState compact title="Não foi possível carregar a lixeira" onRetry={onRetry} />
            ) : items.length === 0 ? (
              <EmptyState icon={Trash2} title="A lixeira está vazia" description="Os itens excluídos aparecem aqui." />
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 p-3 rounded-lg border border-border/50 bg-muted/30 hover:bg-muted/50 transition-colors"
                >
                  <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center text-muted-foreground font-semibold text-sm shrink-0">
                    {item.label.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{item.label}</p>
                    {item.sublabel && (
                      <p className="text-[11px] text-muted-foreground truncate">{item.sublabel}</p>
                    )}
                    <p className="text-[11px] text-muted-foreground">
                      Excluído {formatDistanceToNow(new Date(item.deleted_at), { addSuffix: true, locale: ptBR })}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-10 w-10 text-primary hover:text-primary"
                          onClick={() => onRestore(item.id)}
                          disabled={isRestoring}
                          aria-label={`Restaurar ${item.label}`}
                        >
                          <RotateCcw className="w-4 h-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Restaurar</TooltipContent>
                    </Tooltip>
                    {onPermanentDelete && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-10 w-10 text-destructive hover:text-destructive"
                            onClick={() => setDeletingId(item.id)}
                            aria-label={`Excluir ${item.label} permanentemente`}
                          >
                            <X className="w-4 h-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Excluir permanentemente</TooltipContent>
                      </Tooltip>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={!!deletingId} onOpenChange={(open) => !open && setDeletingId(null)}>
        <AlertDialogContent className="bg-card border-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-destructive" />
              Excluir permanentemente?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. O {entityName} será permanentemente removido do sistema.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => { if (deletingId) { onPermanentDelete?.(deletingId); setDeletingId(null); } }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Excluir permanentemente
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default GenericTrashBin;
