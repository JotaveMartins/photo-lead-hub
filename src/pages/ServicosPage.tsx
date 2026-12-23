import { useState } from "react";
import { Package, Pencil, Plus, SearchX, Trash2, TrendingUp } from "lucide-react";
import GenericTrashBin from "@/components/GenericTrashBin";
import ServiceModal from "@/components/ServiceModal";
import StatsCard from "@/components/StatsCard";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { ListSkeleton } from "@/components/ui/list-skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { SearchInput } from "@/components/ui/search-input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useServices, useDeleteService, useDeletedServices, useRestoreService, usePermanentDeleteService, type Service } from "@/hooks/useServices";
import { billingSuffix } from "@/lib/businessSegments";
import { cn, normalizeText } from "@/lib/utils";

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);

const formatHours = (hours: number) => `${String(hours).replace(".", ",")}h`;

const ServicosPage = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const { data: services = [], isLoading, isError, refetch } = useServices();
  const { data: deletedServices = [], isError: trashError, refetch: refetchTrash } = useDeletedServices();
  const deleteService = useDeleteService();
  const restoreService = useRestoreService();
  const permanentDeleteService = usePermanentDeleteService();

  const openModal = (service: Service | null) => {
    setEditingService(service);
    setIsModalOpen(true);
  };

  const query = normalizeText(searchQuery);
  const filtered = services.filter((s) =>
    !query || [s.nome, s.categoria, s.descricao].some((text) => normalizeText(text).includes(query)));

  const ticketMedio = services.length
    ? services.reduce((sum, s) => sum + s.valor_base, 0) / services.length
    : 0;

  const trashItems = deletedServices.map((s) => ({
    id: s.id,
    label: s.nome,
    sublabel: formatCurrency(s.valor_base),
    deleted_at: s.deleted_at!,
  }));

  const newButton = (
    <Button onClick={() => openModal(null)}>
      <Plus className="h-4 w-4" /> Novo item
    </Button>
  );

  const renderList = () => {
    if (isLoading) return <ListSkeleton rows={6} className="p-4" />;
    if (isError) return <ErrorState title="Não foi possível carregar os produtos e serviços" onRetry={() => refetch()} />;
    if (!services.length) {
      return (
        <EmptyState
          icon={Package}
          title="Nenhum produto ou serviço cadastrado"
          description="Cadastre o primeiro com foto, informações e valor para usar nas vendas e na IA."
          action={newButton}
        />
      );
    }
    if (!filtered.length) {
      return <EmptyState icon={SearchX} title="Nenhum item encontrado" description="Tente buscar por outro nome." />;
    }
    return (
      <>
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="text-foreground">Produto ou serviço</TableHead>
              <TableHead className="text-foreground">Valor</TableHead>
              <TableHead className="text-foreground">Custo</TableHead>
              <TableHead className="text-foreground">Margem</TableHead>
              <TableHead className="text-right text-foreground">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((service) => {
              const margem = service.custo_interno && service.valor_base
                ? ((service.valor_base - service.custo_interno) / service.valor_base) * 100
                : null;
              const details = [
                service.duracao_horas ? `${formatHours(service.duracao_horas)} de duração` : null,
                service.precos?.length ? `mais ${service.precos.length} ${service.precos.length === 1 ? "opção" : "opções"} de duração` : null,
              ].filter(Boolean).join(", ");
              return (
                <TableRow key={service.id} className="cursor-pointer hover:bg-muted/30" onClick={() => openModal(service)}>
                  <TableCell>
                    <div className="flex min-w-[220px] items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                        {service.fotos?.[0]
                          ? <img src={service.fotos[0]} alt="" loading="lazy" className="h-full w-full object-cover" />
                          : <Package className="h-5 w-5 text-muted-foreground" />}
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-foreground">{service.nome}</p>
                        {service.descricao && <p className="line-clamp-1 max-w-md text-xs text-muted-foreground">{service.descricao}</p>}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-foreground">
                    {formatCurrency(service.valor_base)}{billingSuffix(service.unidade_cobranca)}
                    {details && <span className="block text-xs text-muted-foreground">{details}</span>}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {service.custo_interno ? formatCurrency(service.custo_interno) : "Não informado"}
                  </TableCell>
                  <TableCell className={cn("text-muted-foreground", margem !== null && (margem >= 0 ? "text-status-success" : "text-destructive"))}>
                    {margem !== null ? `${margem.toFixed(0)}%` : "Não calculada"}
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-1">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-10 w-10" aria-label={`Editar ${service.nome}`} onClick={() => openModal(service)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Editar</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-10 w-10 text-muted-foreground hover:text-destructive"
                            aria-label={`Mover ${service.nome} para a lixeira`}
                            disabled={deleteService.isPending}
                            onClick={() => deleteService.mutate(service.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Mover para lixeira</TooltipContent>
                      </Tooltip>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <p className="border-t border-border p-4 text-sm text-muted-foreground">
          Mostrando {filtered.length} de {services.length} {services.length === 1 ? "item" : "itens"}
        </p>
      </>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Produtos e serviços"
        description="Cadastre fotos, informações e valores. A IA de atendimento usa este catálogo."
        secondaryActions={
          <GenericTrashBin
            items={trashItems}
            onRestore={(id) => restoreService.mutate(id)}
            onPermanentDelete={(id) => permanentDeleteService.mutate(id)}
            isRestoring={restoreService.isPending}
            isError={trashError}
            onRetry={() => refetchTrash()}
            entityName="item"
          />
        }
        action={newButton}
      />

      {!isLoading && !isError && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <StatsCard title="Itens cadastrados" value={services.length} icon={Package} variant="primary" />
          <StatsCard title="Valor médio" value={formatCurrency(ticketMedio)} icon={TrendingUp} variant="success" />
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="border-b border-border p-4">
          <SearchInput
            containerClassName="max-w-md"
            placeholder="Buscar por nome ou informação"
            value={searchQuery}
            onValueChange={setSearchQuery}
          />
        </div>
        {renderList()}
      </Card>

      <ServiceModal open={isModalOpen} onOpenChange={setIsModalOpen} service={editingService} />
    </div>
  );
};

export default ServicosPage;
