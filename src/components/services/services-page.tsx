"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarBlank,
  Clock,
  PencilSimple,
  Plus,
  Power,
  Trash,
  Wrench,
  X,
} from "@phosphor-icons/react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dropdown } from "@/components/ui/dropdown";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import { fetchOwnWorkshop } from "@/lib/supabase/current-profile";
import { assertMutationRows } from "@/lib/supabase/mutations";
import { cn } from "@/lib/utils/cn";
import { formatCurrency } from "@/lib/utils/format";
import { ServicePricingFields } from "@/components/services/pricing-fields";
import {
  calculateProductUsageCost,
  calculateServiceUsageCost,
  type ProductItem,
  type ServiceProductUsage,
} from "@/lib/products/catalog";
import {
  clearLocalCatalogStorage,
  importLocalCatalogToSupabase,
  loadSupabaseCatalog,
  readLocalCatalogFromStorage,
  replaceSupabaseServiceUsages,
} from "@/lib/products/supabase-catalog";

interface ServiceItem {
  id: string;
  workshop_id: string;
  name: string;
  description: string | null;
  price: number | string;
  duration_minutes: number | null;
  active: boolean;
  category?: string | null;
}

interface ServiceForm {
  name: string;
  category: string;
  description: string;
  price: string;
  durationMinutes: string;
  productUsages: ServiceProductUsage[];
}

const emptyForm: ServiceForm = {
  name: "",
  category: "Outros",
  description: "",
  price: "",
  durationMinutes: "60",
  productUsages: [],
};

const SERVICE_ICON_WEIGHT = "light" as const;

const durationOptions = Array.from({ length: 16 }, (_, index) => {
  const minutes = 30 + index * 30;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  return {
    value: String(minutes),
    label:
      hours === 0
        ? "30 min"
        : remainingMinutes === 0
          ? `${hours}h`
          : `${hours}h30`,
  };
});

const SERVICE_FORM_EXIT_MS = 180;
const LEGACY_SERVICE_CATEGORIES_STORAGE_KEY = "auto-estetica-service-categories";
const SERVICE_CATEGORY_OPTIONS_STORAGE_KEY =
  "auto-estetica-service-category-options";

type CatalogKind = "coating" | "stage" | "servico";
type CatalogTypeFilter = "all" | CatalogKind;

interface CatalogRow {
  id: string;
  kind: CatalogKind;
  name: string;
  summary: string;
  price: number;
  durationMinutes: number | null;
  active: boolean;
  service?: ServiceItem;
}

interface ServiceCategoryOption {
  value: string;
  label: string;
  custom?: boolean;
}

const defaultServiceCategoryOptions: ServiceCategoryOption[] = [
  { value: "Coating", label: "Coating" },
  { value: "Lavagem", label: "Lavagem" },
  { value: "Polimento", label: "Polimento" },
  { value: "Higienização", label: "Higienização" },
  { value: "Detalhamento", label: "Detalhamento" },
  { value: "Outros", label: "Outros" },
];

const CATALOG_KIND_LABEL: Record<CatalogKind, string> = {
  coating: "Coating",
  stage: "Stage",
  servico: "Serviço",
};

const CATALOG_KIND_BADGE: Record<CatalogKind, string> = {
  coating: "bg-premium/10 text-premium",
  stage: "bg-primary/10 text-primary",
  servico: "bg-background text-muted",
};

/**
 * Stage não é um tipo de serviço, é um jeito de vender vários de uma vez —
 * então não filtra junto de Coating e Serviços. Os stages continuam no
 * catálogo, com a etiqueta deles, e entram no filtro "Serviços".
 */
const CATALOG_TYPE_FILTERS: { id: CatalogTypeFilter; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "coating", label: "Coating" },
  { id: "servico", label: "Serviços" },
];

function CatalogTypeBadge({ kind }: { kind: CatalogKind }) {
  return (
    <span
      className={cn(
        "inline-flex rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide",
        CATALOG_KIND_BADGE[kind]
      )}
    >
      {CATALOG_KIND_LABEL[kind]}
    </span>
  );
}

function kindFromCategory(category: string): CatalogKind {
  const normalized = category.trim().toLowerCase();
  if (normalized === "coating") return "coating";
  if (normalized === "stage" || normalized === "stages") return "stage";
  return "servico";
}

function categoryFromKind(kind: CatalogKind) {
  if (kind === "coating") return "Coating";
  if (kind === "stage") return "Stages";
  return "Outros";
}

/**
 * O que dá para escolher ao cadastrar.
 *
 * Stage saiu: o filtro logo acima já não o oferecia há tempos, pelo motivo
 * escrito lá — não é um tipo de serviço, é um jeito de vender vários de uma
 * vez. Só o formulário de cadastro continuava oferecendo, e a oficina não
 * tinha nenhum cadastrado assim.
 *
 * O resto do `stage` fica de pé de propósito: a etiqueta, a cor e o
 * `kindFromCategory` seguem entendendo a categoria "Stages", então uma linha
 * antiga ou vinda de fora ainda aparece com o nome certo em vez de virar
 * "Serviço" em silêncio. O que não dá mais é criar uma nova.
 */
const SERVICE_TYPE_OPTIONS: { id: CatalogKind; label: string }[] = [
  { id: "coating", label: "Coating" },
  { id: "servico", label: "Serviço" },
];

function ServiceTypePicker({
  value,
  onChange,
}: {
  value: CatalogKind;
  onChange: (kind: CatalogKind) => void;
}) {
  return (
    <div className="mb-4">
      <p className="label-caps mb-2 text-muted">Tipo</p>
      <div className="flex flex-wrap items-center gap-1.5">
        {SERVICE_TYPE_OPTIONS.map((option) => {
          const selected = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => onChange(option.id)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                selected
                  ? "border-primary bg-primary text-white"
                  : "border-border bg-card text-muted hover:border-primary/30 hover:text-foreground"
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function parsePrice(value: string) {
  const normalized = value.replace(/\./g, "").replace(",", ".");
  const price = Number(normalized);

  if (!Number.isFinite(price) || price < 0) {
    throw new Error("Informe um preço válido.");
  }

  return price;
}

function parseDuration(value: string) {
  const duration = Number(value);

  if (!Number.isInteger(duration) || duration <= 0) {
    throw new Error("Informe uma duração válida.");
  }

  return duration;
}

function formatDuration(minutes: number | null) {
  if (!minutes) return "";

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  if (hours === 0) return `${remainingMinutes} min`;
  if (remainingMinutes === 0) return `${hours}h`;
  return `${hours}h${String(remainingMinutes).padStart(2, "0")}`;
}


function getServiceCategory(service: Pick<ServiceItem, "category">) {
  return service.category?.trim() || "Outros";
}

function mergeServiceCategoryOptions(
  services: ServiceItem[],
  customOptions: ServiceCategoryOption[]
) {
  const values = new Set<string>([
    ...defaultServiceCategoryOptions.map((option) => option.value),
    ...services.map((service) => getServiceCategory(service)),
    ...customOptions.map((option) => option.value),
  ]);

  const options: ServiceCategoryOption[] = [];
  defaultServiceCategoryOptions.forEach((option) => {
    if (values.has(option.value)) {
      options.push(option);
      values.delete(option.value);
    }
  });
  customOptions.forEach((option) => {
    if (values.has(option.value)) {
      options.push(option);
      values.delete(option.value);
    }
  });
  values.forEach((value) => {
    options.push({ value, label: value, custom: true });
  });

  return options;
}

async function migrateLegacyServiceCategories(
  supabase: ReturnType<typeof createClient>,
  workshopId: string,
  services: ServiceItem[]
) {
  if (typeof window === "undefined" || services.length === 0) {
    return services;
  }

  const storedCategories = window.localStorage.getItem(
    LEGACY_SERVICE_CATEGORIES_STORAGE_KEY
  );
  if (!storedCategories) {
    return services;
  }

  let legacyCategories: Record<string, string>;
  try {
    legacyCategories = JSON.parse(storedCategories) as Record<string, string>;
  } catch {
    window.localStorage.removeItem(LEGACY_SERVICE_CATEGORIES_STORAGE_KEY);
    return services;
  }

  const pendingUpdates = services.filter((service) => {
    const legacyCategory = legacyCategories[service.id]?.trim();
    return legacyCategory && legacyCategory !== getServiceCategory(service);
  });

  if (pendingUpdates.length > 0) {
    await Promise.all(
      pendingUpdates.map((service) =>
        supabase
          .from("services")
          .update({ category: legacyCategories[service.id] })
          .eq("id", service.id)
          .eq("workshop_id", workshopId)
      )
    );

    const { data } = await supabase
      .from("services")
      .select("*")
      .eq("workshop_id", workshopId)
      .order("active", { ascending: false })
      .order("name", { ascending: true });

    window.localStorage.removeItem(LEGACY_SERVICE_CATEGORIES_STORAGE_KEY);
    return (data as ServiceItem[]) ?? services;
  }

  window.localStorage.removeItem(LEGACY_SERVICE_CATEGORIES_STORAGE_KEY);
  return services;
}

export function ServicesPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  const [typeFilter, setTypeFilter] = useState<CatalogTypeFilter>("all");

  const [services, setServices] = useState<ServiceItem[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [serviceProductUsages, setServiceProductUsages] = useState<
    Record<string, ServiceProductUsage[]>
  >({});
  const [serviceCategoryOptions, setServiceCategoryOptions] = useState<
    ServiceCategoryOption[]
  >(defaultServiceCategoryOptions);
  const [serviceCategoryOptionsLoaded, setServiceCategoryOptionsLoaded] =
    useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [workshopId, setWorkshopId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [formClosing, setFormClosing] = useState(false);
  const [formAnimationKey, setFormAnimationKey] = useState(0);
  const [editingService, setEditingService] = useState<ServiceItem | null>(null);
  const [form, setForm] = useState<ServiceForm>(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [serviceToDelete, setServiceToDelete] = useState<ServiceItem | null>(null);
  const [deletingService, setDeletingService] = useState(false);
  const [deleteServiceError, setDeleteServiceError] = useState<string | null>(null);
  const [deleteBlockedByHistory, setDeleteBlockedByHistory] = useState(false);
  const closeFormTimeoutRef = useRef<number | null>(null);
  const catalogSyncStartedRef = useRef(false);

  function clearCloseFormTimeout() {
    if (closeFormTimeoutRef.current) {
      window.clearTimeout(closeFormTimeoutRef.current);
      closeFormTimeoutRef.current = null;
    }
  }

  async function loadServices() {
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
      .eq("workshop_id", profileWorkshopId)
      .order("active", { ascending: false })
      .order("name", { ascending: true });

    if (servicesError) {
      setError(servicesError.message);
    } else {
      const loadedServices = await migrateLegacyServiceCategories(
        supabase,
        profileWorkshopId,
        (data as ServiceItem[]) ?? []
      );
      setServices(loadedServices);
    }

    setLoading(false);
  }

  useEffect(() => {
    void Promise.resolve().then(loadServices);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => {
      const storedServiceCategoryOptions = window.localStorage.getItem(
        SERVICE_CATEGORY_OPTIONS_STORAGE_KEY
      );

      if (storedServiceCategoryOptions) {
        try {
          const customCategories = JSON.parse(
            storedServiceCategoryOptions
          ) as ServiceCategoryOption[];
          setServiceCategoryOptions((prev) =>
            mergeServiceCategoryOptions([], [
              ...prev.filter((option) => option.custom),
              ...customCategories,
            ])
          );
        } catch {
          window.localStorage.removeItem(SERVICE_CATEGORY_OPTIONS_STORAGE_KEY);
        }
      }
      setServiceCategoryOptionsLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (!workshopId || catalogSyncStartedRef.current) {
      return;
    }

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
        setServiceProductUsages(catalog.serviceProductUsages);
      } catch {
        // Catálogo é conveniência aqui: sem ele a tela de serviços segue.
      }
    });
  }, [supabase, workshopId]);

  useEffect(() => {
    if (!serviceCategoryOptionsLoaded) return;

    const customCategories = serviceCategoryOptions.filter(
      (option) => option.custom
    );
    window.localStorage.setItem(
      SERVICE_CATEGORY_OPTIONS_STORAGE_KEY,
      JSON.stringify(customCategories)
    );
  }, [serviceCategoryOptions, serviceCategoryOptionsLoaded]);

  useEffect(() => {
    if (!serviceCategoryOptionsLoaded) return;

    setServiceCategoryOptions((prev) => {
      const merged = mergeServiceCategoryOptions(
        services,
        prev.filter((option) => option.custom)
      );
      const prevValues = prev.map((option) => option.value).join("|");
      const mergedValues = merged.map((option) => option.value).join("|");
      return prevValues === mergedValues ? prev : merged;
    });
  }, [services, serviceCategoryOptionsLoaded]);

  useEffect(() => {
    return clearCloseFormTimeout;
  }, []);

  function showForm() {
    clearCloseFormTimeout();
    setFormClosing(false);
    setFormOpen(true);
    setFormAnimationKey((current) => current + 1);
  }

  function setFormKind(kind: CatalogKind) {
    setForm((prev) => {
      const currentKind = kindFromCategory(prev.category);
      if (kind === currentKind) return prev;
      return { ...prev, category: categoryFromKind(kind) };
    });
  }

  function openCreateForm() {
    setEditingService(null);
    const kind = typeFilter === "all" ? "servico" : typeFilter;
    setForm({ ...emptyForm, category: categoryFromKind(kind) });
    setError(null);
    showForm();
  }

  function openEditForm(service: ServiceItem) {
    setFormOpen(false);
    setFormClosing(false);
    setEditingService(service);
    setForm({
      name: service.name,
      category: getServiceCategory(service),
      description: service.description ?? "",
      price: String(service.price ?? ""),
      durationMinutes: String(service.duration_minutes ?? 60),
      productUsages: serviceProductUsages[service.id] ?? [],
    });
    setError(null);
  }

  function closeForm() {
    // If editing inline (no top form open), just reset editing state immediately
    if (!formOpen) {
      setEditingService(null);
      setForm(emptyForm);
      setError(null);
      return;
    }

    clearCloseFormTimeout();
    setFormClosing(true);

    closeFormTimeoutRef.current = window.setTimeout(() => {
      setEditingService(null);
      setForm(emptyForm);
      setError(null);
      setFormOpen(false);
      setFormClosing(false);
      closeFormTimeoutRef.current = null;
    }, SERVICE_FORM_EXIT_MS);
  }

  async function handleSaveService(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!workshopId) {
      setError("Oficina não encontrada.");
      return;
    }

    if (!form.name.trim()) {
      setError("Informe o nome do serviço.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      // Linha pela metade não vai para o banco. A avulsa não tem produto: é o
      // nome que a torna válida, não o catálogo.
      const productUsages = form.productUsages.filter((usage) =>
        usage.productId
          ? Boolean(usage.amount.trim()) &&
            products.some((item) => item.id === usage.productId)
          : Boolean(usage.label?.trim())
      );
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        price: parsePrice(form.price || "0"),
        duration_minutes: parseDuration(form.durationMinutes),
        category: form.category,
      };
      let savedServiceId = editingService?.id;

      if (editingService) {
        const { data: updatedRows, error: updateError } = await supabase
          .from("services")
          .update(payload)
          .eq("id", editingService.id)
          .select("id");

        assertMutationRows(updatedRows, updateError, "atualizar o serviço");
      } else {
        const { data: insertedService, error: insertError } = await supabase
          .from("services")
          .insert({
            ...payload,
            workshop_id: workshopId,
          })
          .select("id")
          .single();

        if (insertError) throw insertError;
        savedServiceId = insertedService.id;
      }

      if (savedServiceId) {
        await replaceSupabaseServiceUsages(
          supabase,
          workshopId,
          savedServiceId,
          productUsages
        );
        setServiceProductUsages((prev) => ({
          ...prev,
          [savedServiceId]: productUsages,
        }));
      }

      await loadServices();
      closeForm();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao salvar o serviço."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(service: ServiceItem) {
    const nextActive = !service.active;

    setError(null);

    const { data: updatedRows, error: updateError } = await supabase
      .from("services")
      .update({ active: nextActive })
      .eq("id", service.id)
      .select("id, active");

    try {
      assertMutationRows(
        updatedRows,
        updateError,
        "alterar o status do serviço"
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao alterar o status do serviço."
      );
      return;
    }

    setServices((prev) =>
      prev.map((item) =>
        item.id === service.id ? { ...item, active: nextActive } : item
      )
    );
  }

  function requestDeleteService(service: ServiceItem) {
    setDeleteServiceError(null);
    setDeleteBlockedByHistory(false);
    setServiceToDelete(service);
  }

  async function executeDeleteService(service: ServiceItem) {
    setDeletingService(true);
    setDeleteServiceError(null);

    try {
      const { error: deleteError } = await supabase
        .from("services")
        .delete()
        .eq("id", service.id);

      if (deleteError) {
        if (deleteError.message.includes("foreign key") || deleteError.code === "23503") {
          // Service linked to history — offer to deactivate instead
          setDeleteBlockedByHistory(true);
          return;
        }
        setDeleteServiceError(deleteError.message);
        return;
      }

      setServiceProductUsages((prev) => {
        const next = { ...prev };
        delete next[service.id];
        return next;
      });
      setServiceToDelete(null);
      await loadServices();
    } catch (err) {
      setDeleteServiceError(
        err instanceof Error ? err.message : "Erro ao excluir o serviço."
      );
    } finally {
      setDeletingService(false);
    }
  }

  async function deactivateServiceInsteadOfDelete(service: ServiceItem) {
    setDeletingService(true);
    try {
      await supabase.from("services").update({ active: false }).eq("id", service.id);
      setServiceToDelete(null);
      setDeleteBlockedByHistory(false);
      await loadServices();
    } catch {
      setDeleteServiceError("Erro ao desativar o serviço.");
    } finally {
      setDeletingService(false);
    }
  }











  const normalizedSearchTerm = searchTerm.trim().toLowerCase();
  // Todo o catálogo vem do banco. Antes os pacotes de stage e coating eram
  // montados a partir do código e os serviços de mesmo nome ficavam ocultos
  // para não duplicar a linha.
  const customServiceRows: CatalogRow[] = services.map((service) => ({
    id: service.id,
    kind: kindFromCategory(getServiceCategory(service)),
    name: service.name,
    summary: service.description?.trim() || "",
    price: Number(service.price) || 0,
    durationMinutes: service.duration_minutes,
    active: service.active,
    service,
  }));
  const catalogRows: CatalogRow[] = [
    ...customServiceRows.filter((row) => row.kind === "coating"),
    ...customServiceRows.filter((row) => row.kind === "stage"),
    ...customServiceRows.filter((row) => row.kind === "servico"),
  ];
  const visibleCatalogRows = catalogRows.filter((row) => {
    const matchesType =
      typeFilter === "all" ||
      row.kind === typeFilter ||
      // Stage é um pacote de serviços: sem isto ele só apareceria em "Todos".
      (typeFilter === "servico" && row.kind === "stage");
    const matchesSearch =
      !normalizedSearchTerm ||
      row.name.toLowerCase().includes(normalizedSearchTerm);
    return matchesType && matchesSearch;
  });

  /**
   * O custo que a precificação montou, por serviço — o card mostra a margem
   * sem obrigar a trocar de aba. Serviço sem itens fica de fora: dizer
   * "margem 100%" em toda linha que ninguém precificou é ruído.
   */
  const productCostByService = useMemo(() => {
    const byService: Record<string, number> = {};
    Object.entries(serviceProductUsages).forEach(([serviceId, usages]) => {
      const total = usages.reduce(
        (sum, usage) => sum + calculateServiceUsageCost(usage, products),
        0
      );
      if (total > 0) byService[serviceId] = total;
    });
    return byService;
  }, [serviceProductUsages, products]);

  function handleBookService(serviceId: string) {
    router.push(`/agenda?packageServices=${serviceId}`);
  }

  const isCreating = formOpen && !editingService;

  return (
    <>
      {error && (
        <div className="mb-4 rounded-lg border border-danger/20 bg-danger/5 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      <div className="sticky top-0 z-20 mb-5 flex flex-col gap-3 bg-background/95 py-2 backdrop-blur-sm sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="max-w-md">
            <Input
              label="Buscar"
              value={searchTerm}
              autoComplete="off"
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Buscar por nome"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {CATALOG_TYPE_FILTERS.map((filter) => {
              const selected = typeFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => setTypeFilter(filter.id)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                    selected
                      ? "border-primary bg-primary text-white"
                      : "border-border bg-card text-muted hover:border-primary/30 hover:text-foreground"
                  )}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>
        </div>
        <Button
          variant="success"
          onClick={() => openCreateForm()}
          className="w-full shrink-0 sm:w-auto"
        >
          <Plus size={16} weight={SERVICE_ICON_WEIGHT} aria-hidden />
          Novo serviço
        </Button>
      </div>

      {loading && visibleCatalogRows.length === 0 && !isCreating ? (
        <div className="rounded-lg border border-border bg-card py-16 text-center text-sm text-muted shadow-card">
          Carregando serviços...
        </div>
      ) : visibleCatalogRows.length === 0 && !loading && !isCreating ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-border bg-card py-16 text-center shadow-card">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-success/10">
            <Wrench
              size={28}
              weight={SERVICE_ICON_WEIGHT}
              className="text-success"
              aria-hidden
            />
          </div>
          <p className="font-medium text-foreground">Nenhum item encontrado</p>
          <p className="mt-1 text-sm text-muted">
            {searchTerm.trim() || typeFilter !== "all"
              ? "Ajuste a busca ou o filtro para ver outros resultados."
              : "Crie um serviço avulso para usar na agenda."}
          </p>
          {typeFilter === "all" && !searchTerm.trim() && (
            <Button
              variant="success"
              className="mt-4 w-full sm:w-auto"
              onClick={() => openCreateForm()}
            >
              <Plus size={16} weight={SERVICE_ICON_WEIGHT} aria-hidden />
              Novo serviço
            </Button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-border border-y border-border">
          {isCreating && (
            <div
              className={cn(
                "bg-background/50",
                formClosing ? "service-form-exit" : "service-form-enter"
              )}
            >
        <form
          key={formAnimationKey}
          onSubmit={handleSaveService}
          autoComplete="off"
          className="w-full p-4 sm:p-5"
        >
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Novo serviço
              </h3>
              <p className="mt-0.5 text-xs text-muted">
                Preencha este item para adicionar ao catálogo.
              </p>
            </div>
            <button
              type="button"
              onClick={closeForm}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-card hover:text-foreground"
              aria-label="Fechar formulário"
            >
              <X size={16} weight={SERVICE_ICON_WEIGHT} aria-hidden />
            </button>
          </div>
          <ServiceTypePicker
            value={kindFromCategory(form.category)}
            onChange={setFormKind}
          />

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Input
              label="Nome do serviço"
              value={form.name}
              autoComplete="off"
              onChange={(event) =>
                setForm((prev) => ({ ...prev, name: event.target.value }))
              }
              placeholder="Lavagem completa"
            />
            <Input
              label="Preço base"
              prefix="R$"
              value={form.price}
              autoComplete="off"
              onChange={(event) =>
                setForm((prev) => ({ ...prev, price: event.target.value }))
              }
              placeholder="150,00"
            />
            <Dropdown
              id="service-duration"
              label="Duração em horas"
              value={form.durationMinutes}
              options={durationOptions}
              onChange={(durationMinutes) =>
                setForm((prev) => ({
                  ...prev,
                  durationMinutes,
                }))
              }
            />
            <Input
              label="Descrição"
              value={form.description}
              autoComplete="off"
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  description: event.target.value,
                }))
              }
              placeholder="Detalhes do serviço"
            />
          </div>

          <ServicePricingFields
            price={parsePrice(form.price || "0")}
            products={products}
            usages={form.productUsages}
            onChange={(productUsages) =>
              setForm((prev) => ({ ...prev, productUsages }))
            }
          />

          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              onClick={closeForm}
              className="w-full sm:w-auto"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="success"
              loading={saving}
              className="w-full sm:w-auto"
            >
              Salvar serviço
            </Button>
          </div>
        </form>
            </div>
          )}
          {visibleCatalogRows.map((row) => {
            const service = row.service;
            const isServiceEditing = Boolean(
              service && editingService?.id === service.id
            );

            if (isServiceEditing && service) {
              return (
                <div
                  key={row.id}
                  className="border-b border-border/70 bg-background/60 last:border-b-0"
                >
                        <form onSubmit={handleSaveService} autoComplete="off" className="w-full p-4 sm:p-5">
                          {/* Header */}
                          <div className="mb-4 flex items-center justify-between gap-4">
                            <div>
                              <h3 className="text-sm font-semibold text-foreground">
                                Editar serviço
                              </h3>
                              <p className="mt-0.5 text-xs text-muted">{service.name}</p>
                            </div>
                            <button
                              type="button"
                              onClick={closeForm}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-card hover:text-foreground"
                              aria-label="Fechar edição"
                            >
                              <X size={16} weight={SERVICE_ICON_WEIGHT} aria-hidden />
                            </button>
                          </div>
                          <ServiceTypePicker
                            value={kindFromCategory(form.category)}
                            onChange={setFormKind}
                          />

                          {/* Fields */}
                          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <Input
                              label="Nome do serviço"
                              value={form.name}
                              autoComplete="off"
                              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                              placeholder="Lavagem completa"
                            />
                            <Input
                              label="Preço base"
                              prefix="R$"
                              value={form.price}
                              autoComplete="off"
                              onChange={(e) => setForm((prev) => ({ ...prev, price: e.target.value }))}
                              placeholder="150,00"
                            />
                            <Dropdown
                              id="service-duration-inline"
                              label="Duração em horas"
                              value={form.durationMinutes}
                              options={durationOptions}
                              onChange={(durationMinutes) => setForm((prev) => ({ ...prev, durationMinutes }))}
                            />
                            <Input
                              label="Descrição"
                              value={form.description}
                              autoComplete="off"
                              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                              placeholder="Detalhes do serviço"
                            />
                          </div>

                          <ServicePricingFields
                            price={parsePrice(form.price || "0")}
                            products={products}
                            usages={form.productUsages}
                            onChange={(productUsages) =>
                              setForm((prev) => ({ ...prev, productUsages }))
                            }
                          />

                          {error && (
                            <div className="mt-4 rounded-lg border border-danger/20 bg-danger/5 px-4 py-3 text-sm text-danger">
                              {error}
                            </div>
                          )}

                          {/* Actions */}
                          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:justify-end">
                            <Button type="button" variant="secondary" onClick={closeForm} className="w-full sm:w-auto">
                              Cancelar
                            </Button>
                            <Button type="submit" variant="success" disabled={saving} className="w-full sm:w-auto">
                              {saving ? "Salvando…" : "Salvar alterações"}
                            </Button>
                          </div>
                        </form>

                </div>
              );
            }

            const durationLabel = formatDuration(row.durationMinutes);

            return (
              <div
                key={row.id}
                className={cn(
                  "px-1 py-4 transition-colors sm:px-2",
                  !row.active && "opacity-60"
                )}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <CatalogTypeBadge kind={row.kind} />
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold leading-tight text-foreground">
                        {row.name}
                      </h3>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                          row.active
                            ? "bg-success/10 text-success"
                            : "bg-muted/15 text-muted"
                        )}
                      >
                        {row.active ? "Ativo" : "Inativo"}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-1 text-xs text-muted">
                      <Clock size={12} weight={SERVICE_ICON_WEIGHT} aria-hidden />
                      {durationLabel || "Duração não informada"}
                    </div>
                    {/* Sempre ocupa duas linhas: sem isso os cards sem descrição
                        encolhem e a coluna de ações desalinha entre si. */}
                    <p
                      className={cn(
                        "mt-1.5 line-clamp-2 min-h-10 text-sm leading-5",
                        row.summary ? "text-muted" : "text-muted/60"
                      )}
                    >
                      {row.summary || "Sem descrição"}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <p className="text-sm font-semibold tabular-nums leading-tight text-foreground">
                      {formatCurrency(row.price)}
                    </p>
                    {service && (
                      <button
                        type="button"
                        onClick={() => openEditForm(service)}
                        className="whitespace-nowrap text-[11px] leading-tight text-muted underline-offset-2 transition-colors hover:text-foreground hover:underline"
                        title="O que entra neste serviço"
                      >
                        {productCostByService[row.id] === undefined ? (
                          "precificar"
                        ) : (
                          <>
                            custo {formatCurrency(productCostByService[row.id])}
                            <span
                              className={cn(
                                "ml-1.5 font-semibold",
                                row.price - productCostByService[row.id] < 0
                                  ? "text-danger"
                                  : "text-foreground"
                              )}
                            >
                              margem{" "}
                              {formatCurrency(
                                row.price - productCostByService[row.id]
                              )}
                            </span>
                          </>
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (service) handleBookService(service.id);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-success/30 bg-success/10 px-2.5 py-1.5 text-[11px] font-semibold text-success transition-colors hover:bg-success/20"
                      title="Agendar"
                      aria-label={`Agendar ${row.name}`}
                    >
                      <CalendarBlank size={12} weight="bold" aria-hidden />
                      Agendar
                    </button>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (service) openEditForm(service);
                        }}
                        className="flex h-6 w-6 items-center justify-center rounded text-muted/60 transition-colors hover:bg-background hover:text-foreground"
                        title="Editar"
                        aria-label={`Editar ${row.name}`}
                      >
                        <PencilSimple
                          size={13}
                          weight={SERVICE_ICON_WEIGHT}
                          aria-hidden
                        />
                      </button>
                      {service && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(service)}
                            className="flex h-6 w-6 items-center justify-center rounded text-muted/60 transition-colors hover:bg-background hover:text-foreground"
                            title={service.active ? "Desativar" : "Ativar"}
                            aria-label={
                              service.active
                                ? "Desativar serviço"
                                : "Ativar serviço"
                            }
                          >
                            <Power
                              size={13}
                              weight={SERVICE_ICON_WEIGHT}
                              aria-hidden
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => requestDeleteService(service)}
                            className="flex h-6 w-6 items-center justify-center rounded text-muted/60 transition-colors hover:bg-background hover:text-danger"
                            title="Excluir"
                            aria-label={`Excluir ${row.name}`}
                          >
                            <Trash
                              size={13}
                              weight={SERVICE_ICON_WEIGHT}
                              aria-hidden
                            />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>

              </div>
            );
          })}
        </div>
      )}

      <style>{`
        @media (prefers-reduced-motion: no-preference) {
          .service-form-enter {
            animation: service-form-enter 220ms ease-out both;
            transform-origin: top center;
          }

          .service-form-exit {
            animation: service-form-exit ${SERVICE_FORM_EXIT_MS}ms ease-in both;
            pointer-events: none;
            transform-origin: top center;
          }
        }

        @keyframes service-form-enter {
          from {
            opacity: 0;
            transform: translateY(-10px) scale(0.98);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        @keyframes service-form-exit {
          from {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
          to {
            opacity: 0;
            transform: translateY(-8px) scale(0.98);
          }
        }
      `}</style>

      <ConfirmDialog
        open={Boolean(serviceToDelete)}
        title={deleteBlockedByHistory ? "Serviço com histórico" : "Excluir serviço"}
        description={
          deleteBlockedByHistory
            ? `"${serviceToDelete?.name}" está vinculado a agendamentos anteriores. O histórico será mantido — deseja desativar o serviço para que não apareça mais em novos agendamentos?`
            : deleteServiceError
            ? deleteServiceError
            : serviceToDelete
            ? `Deseja excluir o serviço "${serviceToDelete.name}"? Esta ação não pode ser desfeita.`
            : ""
        }
        confirmLabel={deleteBlockedByHistory ? "Desativar serviço" : "Excluir serviço"}
        loading={deletingService}
        onCancel={() => {
          if (!deletingService) {
            setServiceToDelete(null);
            setDeleteServiceError(null);
            setDeleteBlockedByHistory(false);
          }
        }}
        onConfirm={() => {
          if (deleteBlockedByHistory && serviceToDelete) {
            void deactivateServiceInsteadOfDelete(serviceToDelete);
          } else if (serviceToDelete && !deleteServiceError) {
            void executeDeleteService(serviceToDelete);
          } else {
            setServiceToDelete(null);
            setDeleteServiceError(null);
          }
        }}
      />
    </>
  );
}
