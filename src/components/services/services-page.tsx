"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CalendarPlus, PencilSimple, Plus } from "@phosphor-icons/react";
import { Header } from "@/components/layout/header";
import {
  ServiceFormModal,
  type DadosDoServico,
  type EstadoDoCatalogo,
} from "@/components/services/service-form-modal";
import { Button } from "@/components/ui/button";
import { CampoDeBusca } from "@/components/ui/campo-de-busca";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { ProductItem, ServiceProductUsage } from "@/lib/products/catalog";
import {
  clearLocalCatalogStorage,
  importLocalCatalogToSupabase,
  loadSupabaseCatalog,
  readLocalCatalogFromStorage,
  replaceSupabaseServiceUsages,
} from "@/lib/products/supabase-catalog";
import {
  agruparServicos,
  categoriaDoServico,
  custoDoServico,
  formatDuration,
  kindFromCategory,
  type ServiceItem,
} from "@/lib/services/catalogo";
import { createClient } from "@/lib/supabase/client";
import { fetchOwnWorkshop } from "@/lib/supabase/current-profile";
import { assertMutationRows } from "@/lib/supabase/mutations";
import { combinaComBusca, valorParaBusca } from "@/lib/utils/busca";
import { formatCurrency } from "@/lib/utils/format";

const ICON_WEIGHT = "light" as const;
const LEGACY_SERVICE_CATEGORIES_STORAGE_KEY = "auto-estetica-service-categories";

/** Serviço, duração, preço, custo, margem e as ações. */
const COLUNAS =
  "@4xl:grid-cols-[minmax(0,1fr)_4.5rem_6.5rem_6.5rem_6.5rem_4.5rem]";
const BOTAO_DA_LINHA =
  "relative z-10 h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-background hover:text-foreground @4xl:h-8 @4xl:w-8";

/** Categorias de quando elas só existiam no navegador, antes da coluna. */
async function migrateLegacyServiceCategories(
  supabase: ReturnType<typeof createClient>,
  workshopId: string,
  services: ServiceItem[]
) {
  const storedCategories = window.localStorage.getItem(
    LEGACY_SERVICE_CATEGORIES_STORAGE_KEY
  );
  if (!storedCategories || services.length === 0) return services;

  let legacyCategories: Record<string, string>;
  try {
    legacyCategories = JSON.parse(storedCategories) as Record<string, string>;
  } catch {
    window.localStorage.removeItem(LEGACY_SERVICE_CATEGORIES_STORAGE_KEY);
    return services;
  }

  const legada = (service: ServiceItem) => legacyCategories[service.id]?.trim();
  const pendentes = services.filter((service) => {
    const categoria = legada(service);
    return categoria && categoria !== categoriaDoServico(service);
  });

  await Promise.all(
    pendentes.map((service) =>
      supabase
        .from("services")
        .update({ category: legacyCategories[service.id] })
        .eq("id", service.id)
        .eq("workshop_id", workshopId)
    )
  );
  window.localStorage.removeItem(LEGACY_SERVICE_CATEGORIES_STORAGE_KEY);

  return services.map((service) =>
    pendentes.includes(service)
      ? { ...service, category: legacyCategories[service.id] }
      : service
  );
}

export function ServicesPage() {
  const supabase = useMemo(() => createClient(), []);

  const [services, setServices] = useState<ServiceItem[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [usagesByService, setUsagesByService] = useState<
    Record<string, ServiceProductUsage[]>
  >({});
  const [catalogo, setCatalogo] = useState<EstadoDoCatalogo>("carregando");
  const [search, setSearch] = useState("");
  const [workshopId, setWorkshopId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Só o id: o formulário lê o serviço da lista e mostra o status na hora.
  const [aberto, setAberto] = useState<{ id: string | null; custo: boolean } | null>(
    null
  );
  const [serviceToDelete, setServiceToDelete] = useState<ServiceItem | null>(null);
  const [deletingService, setDeletingService] = useState(false);
  const [deleteServiceError, setDeleteServiceError] = useState<string | null>(null);
  const [deleteBlockedByHistory, setDeleteBlockedByHistory] = useState(false);
  const catalogSyncStartedRef = useRef(false);

  const loadServices = useCallback(async () => {
    setLoading(true);

    const { workshopId: profileWorkshopId } = await fetchOwnWorkshop(supabase);

    if (!profileWorkshopId) {
      setLoading(false);
      return;
    }

    setWorkshopId(profileWorkshopId);

    const { data, error: servicesError } = await supabase
      .from("services")
      .select("*")
      .eq("workshop_id", profileWorkshopId);

    if (servicesError) {
      setError(servicesError.message);
    } else {
      setError(null);
      setServices(
        await migrateLegacyServiceCategories(
          supabase,
          profileWorkshopId,
          (data as ServiceItem[]) ?? []
        )
      );
    }

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    void Promise.resolve().then(loadServices);
  }, [loadServices]);

  useEffect(() => {
    if (!workshopId || catalogSyncStartedRef.current) return;
    catalogSyncStartedRef.current = true;

    void Promise.resolve().then(async () => {
      try {
        const localCatalog = readLocalCatalogFromStorage();
        if (localCatalog.hasData) {
          await importLocalCatalogToSupabase(
            supabase,
            workshopId,
            localCatalog.products,
            localCatalog.typeOptions,
            localCatalog.serviceProductUsages
          );
          clearLocalCatalogStorage();
        }

        const catalog = await loadSupabaseCatalog(supabase, workshopId);
        setProducts(catalog.products);
        setUsagesByService(catalog.serviceProductUsages);
        setCatalogo("pronto");
      } catch {
        // A lista de serviços segue sem o custo. Quem edita precisa saber:
        // sem isto, salvar trocava os custos guardados por uma lista vazia.
        setCatalogo("falhou");
      }
    });
  }, [supabase, workshopId]);

  /**
   * O custo que a precificação montou, por serviço. Quem não tem item fica de
   * fora: "margem 100%" em toda linha que ninguém precificou é ruído.
   */
  const custoPorServico = useMemo(() => {
    const porServico = new Map<string, number>();
    Object.entries(usagesByService).forEach(([serviceId, usages]) => {
      const total = custoDoServico(usages, products);
      if (total > 0) porServico.set(serviceId, total);
    });
    return porServico;
  }, [usagesByService, products]);

  async function handleSave(dados: DadosDoServico) {
    if (!workshopId) throw new Error("Oficina não encontrada.");

    const payload = {
      name: dados.name,
      description: dados.description || null,
      price: dados.price,
      duration_minutes: dados.durationMinutes,
      category: dados.category,
    };
    let serviceId = aberto?.id ?? null;

    if (serviceId) {
      const { data, error: updateError } = await supabase
        .from("services")
        .update(payload)
        .eq("id", serviceId)
        .select("id");
      assertMutationRows(data, updateError, "atualizar o serviço");
    } else {
      const { data, error: insertError } = await supabase
        .from("services")
        .insert({ ...payload, workshop_id: workshopId })
        .select("id")
        .single();
      if (insertError) throw new Error(insertError.message);
      serviceId = data.id as string;
      // Se o custo falhar adiante, tentar de novo edita este em vez de criar
      // um segundo serviço igual.
      setAberto({ id: serviceId, custo: false });
    }

    if (dados.productUsages) {
      // Linha pela metade não vai para o banco. A avulsa não tem produto: é o
      // nome que a torna válida, não o catálogo.
      const usages = dados.productUsages.filter((usage) =>
        usage.productId
          ? Boolean(usage.amount.trim()) &&
            products.some((item) => item.id === usage.productId)
          : Boolean(usage.label?.trim())
      );
      await replaceSupabaseServiceUsages(supabase, workshopId, serviceId, usages);
      const salvo = serviceId;
      setUsagesByService((prev) => ({ ...prev, [salvo]: usages }));
    }

    await loadServices();
  }

  async function handleToggleActive(service: ServiceItem) {
    const active = !service.active;
    const { data, error: updateError } = await supabase
      .from("services")
      .update({ active })
      .eq("id", service.id)
      .select("id");
    assertMutationRows(data, updateError, "alterar o status do serviço");

    setServices((prev) =>
      prev.map((item) => (item.id === service.id ? { ...item, active } : item))
    );
  }

  function fecharExclusao() {
    setServiceToDelete(null);
    setDeleteServiceError(null);
    setDeleteBlockedByHistory(false);
  }

  async function executeDeleteService(service: ServiceItem) {
    setDeletingService(true);
    setDeleteServiceError(null);

    try {
      const { data, error: deleteError } = await supabase
        .from("services")
        .delete()
        .eq("id", service.id)
        .select("id");

      if (
        deleteError &&
        (deleteError.code === "23503" || deleteError.message.includes("foreign key"))
      ) {
        // Tem agendamento com ele: apagar levaria o histórico junto.
        setDeleteBlockedByHistory(true);
        return;
      }
      assertMutationRows(data, deleteError, "excluir o serviço");

      setServices((prev) => prev.filter((item) => item.id !== service.id));
      fecharExclusao();
      setAberto(null);
    } catch (err) {
      setDeleteServiceError(
        err instanceof Error ? err.message : "Erro ao excluir o serviço."
      );
    } finally {
      setDeletingService(false);
    }
  }

  async function desativarEmVezDeExcluir(service: ServiceItem) {
    setDeletingService(true);
    try {
      if (service.active) await handleToggleActive(service);
      fecharExclusao();
    } catch (err) {
      setDeleteBlockedByHistory(false);
      setDeleteServiceError(
        err instanceof Error ? err.message : "Erro ao desativar o serviço."
      );
    } finally {
      setDeletingService(false);
    }
  }

  const achados = services.filter((service) => {
    const custo = custoPorServico.get(service.id);
    return combinaComBusca(
      // Sem a descrição: "lavagem" trazia o polimento que tira marca de lavagem.
      [
        service.name,
        kindFromCategory(categoriaDoServico(service)),
        categoriaDoServico(service),
        formatDuration(service.duration_minutes),
        valorParaBusca(Number(service.price) || 0),
        service.active ? null : "desativado",
        catalogo === "pronto" && custo === undefined ? "sem custo" : null,
      ],
      search
    );
  });
  const grupos = agruparServicos(achados);
  const servicoAberto = services.find((item) => item.id === aberto?.id) ?? null;

  return (
    <>
      <Header
        title="Serviços"
        description={
          loading && services.length === 0
            ? "\u00a0" // guarda a linha: a lista logo abaixo já diz que carrega
            : `${services.length} ${services.length === 1 ? "serviço" : "serviços"} no catálogo`
        }
        actions={
          <Button
            variant="primary"
            onClick={() => setAberto({ id: null, custo: false })}
          >
            <Plus size={16} weight={ICON_WEIGHT} aria-hidden />
            Novo serviço
          </Button>
        }
      />

      {error && (
        <p
          role="alert"
          className="mb-3 rounded-lg border border-danger/20 bg-danger/5 px-4 py-3 text-sm text-danger"
        >
          {error}
        </p>
      )}

      {services.length > 0 && (
        <div className="mb-3">
          <CampoDeBusca
            valor={search}
            onChange={setSearch}
            placeholder="Nome, tipo ou preço"
            rotulo="Buscar serviço por nome, tipo, preço ou duração"
            achados={achados.length}
            total={services.length}
          />
        </div>
      )}

      {/* A folga embaixo é do botão "+", que cobria as ações da última linha. */}
      <div className="@container overflow-hidden rounded-[0.875rem] border border-border/65 bg-card shadow-card sm:mb-16">
        {loading && services.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">Carregando serviços...</p>
        ) : services.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">
            Nenhum serviço ainda. Cadastre o primeiro em Novo serviço.
          </p>
        ) : achados.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">
            Nada encontrado para “{search.trim()}”.
          </p>
        ) : (
          <>
            <div
              className={`hidden items-center gap-x-4 border-b border-border/70 px-5 py-3 text-xs font-medium text-muted @4xl:grid ${COLUNAS}`}
            >
              <span>Serviço</span>
              <span>Duração</span>
              <span className="text-right">Preço</span>
              <span className="text-right">Custo</span>
              <span className="text-right">Margem</span>
              <span className="text-right">Ações</span>
            </div>
            {grupos.map((grupo) => (
              <section
                key={grupo.id}
                aria-label={grupo.nome}
                className="border-b border-border/60 last:border-b-0"
              >
                <h2 className="border-b border-border/60 bg-background/70 px-4 py-2 text-sm font-medium text-muted @4xl:px-5">
                  {grupo.nome}
                  <span className="ml-1.5 font-normal">{grupo.itens.length}</span>
                </h2>
                {grupo.itens.map((service) => {
                  const preco = Number(service.price) || 0;
                  const custo = custoPorServico.get(service.id);
                  const margem = custo === undefined ? null : preco - custo;
                  const duracao = formatDuration(service.duration_minutes);

                  return (
                    <article
                      key={service.id}
                      className={`relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-border/60 px-4 py-3 transition-colors last:border-b-0 hover:bg-background/60 @4xl:px-5 @4xl:py-2.5 ${COLUNAS}`}
                    >
                      <div className="min-w-0">
                        {/* A linha inteira abre o serviço: a área do botão se
                            estende por cima dela, e os outros ficam acima. */}
                        <h3
                          className={`text-base font-semibold @4xl:text-sm ${
                            service.active ? "text-foreground" : "text-muted"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setAberto({ id: service.id, custo: false })}
                            className="block w-full break-words text-left after:absolute after:inset-0 focus:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-accent/40"
                            aria-label={`Abrir ${service.name}`}
                          >
                            {service.name}
                          </button>
                        </h3>
                        {service.description && (
                          <p className="hidden truncate text-xs text-muted @4xl:block">
                            {service.description}
                          </p>
                        )}
                        <p className="mt-0.5 text-sm tabular-nums text-muted @4xl:hidden">
                          {[
                            duracao,
                            margem !== null && `margem ${formatCurrency(margem)}`,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>

                      <p className="hidden text-sm tabular-nums text-foreground @4xl:block">
                        {duracao || <span className="text-muted">—</span>}
                      </p>
                      <p className="hidden text-right text-sm font-semibold tabular-nums text-foreground @4xl:block">
                        {formatCurrency(preco)}
                      </p>
                      <p className="hidden text-right text-sm tabular-nums text-foreground @4xl:block">
                        {custo !== undefined ? (
                          formatCurrency(custo)
                        ) : catalogo === "pronto" ? (
                          <button
                            type="button"
                            onClick={() => setAberto({ id: service.id, custo: true })}
                            className="relative z-10 rounded text-sm text-muted underline-offset-2 transition-colors hover:text-foreground hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                            aria-label={`Precificar ${service.name}`}
                          >
                            Precificar
                          </button>
                        ) : null}
                      </p>
                      <p
                        className={`hidden text-right text-sm font-medium tabular-nums @4xl:block ${
                          margem !== null && margem < 0
                            ? "text-danger"
                            : "text-foreground"
                        }`}
                      >
                        {margem !== null && formatCurrency(margem)}
                      </p>

                      <div className="-mr-2 flex items-center justify-end">
                        <span className="text-base font-semibold tabular-nums text-foreground @4xl:hidden">
                          {formatCurrency(preco)}
                        </span>
                        {service.active ? (
                          <Link
                            href={`/agenda?packageServices=${service.id}`}
                            className={`flex ${BOTAO_DA_LINHA}`}
                            title="Agendar"
                            aria-label={`Agendar ${service.name}`}
                          >
                            <CalendarPlus size={18} weight={ICON_WEIGHT} aria-hidden />
                          </Link>
                        ) : (
                          <span className="w-11 @4xl:w-8" aria-hidden />
                        )}
                        <button
                          type="button"
                          onClick={() => setAberto({ id: service.id, custo: false })}
                          className={`hidden @4xl:flex ${BOTAO_DA_LINHA}`}
                          title="Editar serviço"
                          aria-label={`Editar ${service.name}`}
                        >
                          <PencilSimple size={16} weight={ICON_WEIGHT} aria-hidden />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </section>
            ))}
          </>
        )}
      </div>

      {aberto && (
        <ServiceFormModal
          service={servicoAberto}
          products={products}
          usages={(aberto.id && usagesByService[aberto.id]) || []}
          catalogo={catalogo}
          irParaCusto={aberto.custo}
          onClose={() => setAberto(null)}
          onSave={handleSave}
          onToggleActive={async () => {
            if (servicoAberto) await handleToggleActive(servicoAberto);
          }}
          onDelete={() => setServiceToDelete(servicoAberto)}
        />
      )}

      <ConfirmDialog
        open={Boolean(serviceToDelete)}
        title={deleteBlockedByHistory ? "Serviço com histórico" : "Excluir serviço"}
        description={
          deleteBlockedByHistory
            ? `“${serviceToDelete?.name}” aparece em agendamentos já feitos, e o histórico precisa dele. ${
                serviceToDelete?.active
                  ? "Quer desativar? Ele some dos novos agendamentos e o histórico fica."
                  : "Ele já está desativado e não aparece nos novos agendamentos."
              }`
            : (deleteServiceError ??
              `Deseja excluir “${serviceToDelete?.name}”? Esta ação não pode ser desfeita.`)
        }
        confirmLabel={
          deleteServiceError
            ? "Entendi"
            : deleteBlockedByHistory
              ? serviceToDelete?.active
                ? "Desativar serviço"
                : "Entendi"
              : "Excluir serviço"
        }
        loading={deletingService}
        onCancel={() => {
          if (!deletingService) fecharExclusao();
        }}
        onConfirm={() => {
          if (!serviceToDelete || deleteServiceError) fecharExclusao();
          else if (deleteBlockedByHistory) void desativarEmVezDeExcluir(serviceToDelete);
          else void executeDeleteService(serviceToDelete);
        }}
      />
    </>
  );
}
