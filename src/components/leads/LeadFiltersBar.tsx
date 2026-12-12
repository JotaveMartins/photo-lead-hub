import { useState } from "react";
import { Bookmark, SlidersHorizontal, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import {
  activeFilterChips, countActiveFilters, EMPTY_FILTERS, ENTRADA_OPTIONS, EVENTO_OPTIONS, ORDEM_OPTIONS,
  RESPOSTA_OPTIONS, TAREFA_OPTIONS, VALOR_OPTIONS, type LeadFilters, type OrdemLeads, type SavedView,
} from "@/lib/leadFilters";

interface Props {
  filters: LeadFilters;
  onChange: (f: LeadFilters) => void;
  origemOptions: readonly string[];
  subcanalOptions: readonly string[];
  campanhaOptions: readonly string[];
  interesseOptions: string[];
  views: SavedView[];
  onSaveView: (name: string) => void;
  onDeleteView: (name: string) => void;
  matchCount: number;
}

const OptionChip = ({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    className={cn(
      "min-h-9 px-3 rounded-md border text-sm transition-colors",
      active ? "border-primary bg-primary/10 text-primary font-medium" : "border-border text-muted-foreground hover:text-foreground hover:border-foreground/30",
    )}
  >
    {children}
  </button>
);

const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <fieldset className="space-y-2">
    <legend className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-2">{title}</legend>
    <div className="flex flex-wrap gap-2">{children}</div>
  </fieldset>
);

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

const LeadFiltersBar = ({ filters, onChange, origemOptions, subcanalOptions, campanhaOptions, interesseOptions, views, onSaveView, onDeleteView, matchCount }: Props) => {
  const [panelOpen, setPanelOpen] = useState(false);
  const [viewsOpen, setViewsOpen] = useState(false);
  const [viewName, setViewName] = useState("");
  const set = (patch: Partial<LeadFilters>) => onChange({ ...filters, ...patch });
  const single = <K extends "evento" | "valor" | "tarefa" | "resposta" | "entrada">(key: K, value: LeadFilters[K]) =>
    set({ [key]: filters[key] === value ? "all" : value } as Partial<LeadFilters>);

  const activeCount = countActiveFilters(filters);
  const chips = activeFilterChips(filters);

  const saveView = () => {
    const name = viewName.trim();
    if (!name) return;
    onSaveView(name);
    setViewName("");
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          containerClassName="flex-1 min-w-[200px] max-w-sm"
          placeholder="Buscar por nome, WhatsApp ou cidade..."
          value={filters.busca}
          onValueChange={(busca) => set({ busca })}
          className="bg-muted border-border h-9"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn("h-9 gap-2", activeCount > 0 && "border-primary text-primary")}
          onClick={() => setPanelOpen(true)}
        >
          <SlidersHorizontal className="w-4 h-4" />
          Filtros{activeCount > 0 ? ` · ${activeCount}` : ""}
        </Button>

        <Popover open={viewsOpen} onOpenChange={setViewsOpen}>
          <PopoverTrigger asChild>
            <Button type="button" variant="outline" size="sm" className="h-9 gap-2">
              <Bookmark className="w-4 h-4" />
              Visões salvas
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-72 space-y-3">
            {views.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma visão salva ainda. Combine filtros e salve abaixo.</p>
            ) : (
              <ul className="space-y-1">
                {views.map((v) => (
                  <li key={v.name} className="flex items-center gap-1">
                    <button
                      type="button"
                      className="flex-1 min-h-9 text-left text-sm px-2 rounded-md hover:bg-muted truncate"
                      onClick={() => { onChange(v.filters); setViewsOpen(false); }}
                    >
                      {v.name}
                    </button>
                    <Button type="button" variant="ghost" size="icon" className="h-9 w-9" aria-label={`Excluir visão ${v.name}`} onClick={() => onDeleteView(v.name)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex gap-2 pt-2 border-t border-border">
              <Input
                aria-label="Nome da visão"
                placeholder="Nome da visão"
                value={viewName}
                onChange={(e) => setViewName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && saveView()}
                className="h-9 bg-muted border-border"
              />
              <Button type="button" size="sm" className="h-9" onClick={saveView} disabled={!viewName.trim()}>Salvar</Button>
            </div>
          </PopoverContent>
        </Popover>

        <Select value={filters.ordem} onValueChange={(v) => set({ ordem: v as OrdemLeads })}>
          <SelectTrigger aria-label="Ordenar cards" className="h-9 w-[200px] bg-muted border-border text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ORDEM_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>Ordenar: {o.label.toLowerCase()}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {chips.map((c) => (
            <span key={c.key} className="inline-flex items-center gap-1 h-8 pl-3 pr-1 rounded-full bg-muted border border-border text-xs text-foreground">
              {c.label}
              <button
                type="button"
                aria-label={`Remover filtro ${c.label}`}
                className="h-6 w-6 rounded-full flex items-center justify-center hover:bg-background"
                onClick={() => onChange(c.remove(filters))}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          <button type="button" className="h-8 px-2 text-xs font-medium text-primary hover:underline" onClick={() => onChange({ ...EMPTY_FILTERS, busca: filters.busca, ordem: filters.ordem })}>
            Limpar filtros
          </button>
        </div>
      )}

      <Sheet open={panelOpen} onOpenChange={setPanelOpen}>
        <SheetContent side="right" className="w-full sm:max-w-md flex flex-col">
          <SheetHeader>
            <SheetTitle>Filtros</SheetTitle>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto space-y-6 py-4 pr-1">
            <Group title="Data do evento">
              {EVENTO_OPTIONS.map((o) => (
                <OptionChip key={o.value} active={filters.evento === o.value} onClick={() => single("evento", o.value)}>{o.label}</OptionChip>
              ))}
            </Group>
            {interesseOptions.length > 0 && (
              <Group title="Interesse">
                {interesseOptions.map((o) => (
                  <OptionChip key={o} active={filters.interesses.includes(o)} onClick={() => set({ interesses: toggle(filters.interesses, o) })}>{o}</OptionChip>
                ))}
              </Group>
            )}
            <Group title="Valor do orçamento">
              {VALOR_OPTIONS.map((o) => (
                <OptionChip key={o.value} active={filters.valor === o.value} onClick={() => single("valor", o.value)}>{o.label}</OptionChip>
              ))}
            </Group>
            <Group title="Canal">
              {origemOptions.map((o) => (
                <OptionChip key={o} active={filters.origens.includes(o)} onClick={() => set({ origens: toggle(filters.origens, o) })}>{o}</OptionChip>
              ))}
            </Group>
            <Group title="Subcanal">
              {subcanalOptions.map((o) => (
                <OptionChip key={o} active={filters.subcanais.includes(o)} onClick={() => set({ subcanais: toggle(filters.subcanais, o) })}>{o}</OptionChip>
              ))}
            </Group>
            {campanhaOptions.length > 0 && (
              <Group title="Campanha">
                {campanhaOptions.map((o) => (
                  <OptionChip key={o} active={filters.campanhas.includes(o)} onClick={() => set({ campanhas: toggle(filters.campanhas, o) })}>{o}</OptionChip>
                ))}
              </Group>
            )}
            <Group title="Tarefas">
              {TAREFA_OPTIONS.map((o) => (
                <OptionChip key={o.value} active={filters.tarefa === o.value} onClick={() => single("tarefa", o.value)}>{o.label}</OptionChip>
              ))}
            </Group>
            <Group title="Conversa no WhatsApp">
              {RESPOSTA_OPTIONS.map((o) => (
                <OptionChip key={o.value} active={filters.resposta === o.value} onClick={() => single("resposta", o.value)}>{o.label}</OptionChip>
              ))}
            </Group>
            <Group title="Entrada no CRM">
              {ENTRADA_OPTIONS.map((o) => (
                <OptionChip key={o.value} active={filters.entrada === o.value} onClick={() => single("entrada", o.value)}>{o.label}</OptionChip>
              ))}
            </Group>
          </div>
          <SheetFooter className="flex-row gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" className="flex-1" onClick={() => onChange({ ...EMPTY_FILTERS, busca: filters.busca, ordem: filters.ordem })}>
              Limpar
            </Button>
            <Button type="button" className="flex-1" onClick={() => setPanelOpen(false)}>
              Ver {matchCount} {matchCount === 1 ? "lead" : "leads"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default LeadFiltersBar;
