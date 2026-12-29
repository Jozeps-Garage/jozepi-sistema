"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Power, Trash, X } from "@phosphor-icons/react";
import { ServicePricingFields } from "@/components/services/pricing-fields";
import { Button } from "@/components/ui/button";
import { Dropdown } from "@/components/ui/dropdown";
import { Input } from "@/components/ui/input";
import type { ProductItem, ServiceProductUsage } from "@/lib/products/catalog";
import {
  categoriaDoServico,
  categoryFromKind,
  kindFromCategory,
  opcoesDeDuracao,
  type CatalogKind,
  type ServiceItem,
} from "@/lib/services/catalogo";
import { useBodyScrollLock } from "@/lib/utils/body-scroll-lock";
import { cn } from "@/lib/utils/cn";
import { formatMoneyInput, parseCurrencyInput } from "@/lib/utils/money";

export interface DadosDoServico {
  name: string;
  category: string;
  description: string;
  price: number;
  durationMinutes: number;
  /** Nulo quando ninguém mexeu nos custos: aí o que está salvo fica como está. */
  productUsages: ServiceProductUsage[] | null;
}

/** De onde vêm os produtos e os custos já montados, que chegam depois. */
export type EstadoDoCatalogo = "carregando" | "pronto" | "falhou";

const ICON_WEIGHT = "light" as const;

/**
 * O que dá para escolher ao cadastrar.
 *
 * Stage ficou de fora: não é um tipo de serviço, é um jeito de vender vários
 * de uma vez. Um antigo continua com o nome certo na lista; o que não dá mais
 * é criar um novo.
 */
const TIPOS: { id: CatalogKind; nome: string }[] = [
  { id: "servico", nome: "Serviço" },
  { id: "coating", nome: "Coating" },
];

function precoDigitado(texto: string) {
  try {
    return texto.trim() ? parseCurrencyInput(texto) : 0;
  } catch {
    return null;
  }
}

/**
 * Um serviço inteiro num lugar só: nome, preço, duração, descrição e custo.
 *
 * Abria no meio da lista e empurrava os outros para baixo; e desativar e
 * excluir moravam em ícones de 13px em cada linha.
 */
export function ServiceFormModal({
  service,
  products,
  usages,
  catalogo,
  irParaCusto = false,
  onClose,
  onSave,
  onToggleActive,
  onDelete,
}: {
  service: ServiceItem | null;
  products: ProductItem[];
  usages: ServiceProductUsage[];
  catalogo: EstadoDoCatalogo;
  /** Veio pelo "Precificar" da lista: abre já na parte do custo. */
  irParaCusto?: boolean;
  onClose: () => void;
  onSave: (dados: DadosDoServico) => Promise<void>;
  onToggleActive: () => Promise<void>;
  onDelete: () => void;
}) {
  const duracaoInicial = service?.duration_minutes ?? 60;
  const [name, setName] = useState(service?.name ?? "");
  const [category, setCategory] = useState(
    service ? categoriaDoServico(service) : "Outros"
  );
  const [description, setDescription] = useState(service?.description ?? "");
  const [price, setPrice] = useState(
    service ? formatMoneyInput(Number(service.price) || 0) : ""
  );
  const [duration, setDuration] = useState(String(duracaoInicial));
  const [custosEditados, setCustosEditados] = useState<ServiceProductUsage[] | null>(
    null
  );
  const [saving, setSaving] = useState(false);
  const [alterandoStatus, setAlterandoStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const custoRef = useRef<HTMLDivElement>(null);
  const descricaoRef = useRef<HTMLTextAreaElement>(null);

  useBodyScrollLock(true);

  // O campo cresce com o texto: com altura fixa a descrição ficava cortada.
  useLayoutEffect(() => {
    const campo = descricaoRef.current;
    if (!campo) return;
    campo.style.height = "auto";
    campo.style.height = `${campo.scrollHeight + 2}px`;
  }, [description]);

  useEffect(() => {
    if (irParaCusto) custoRef.current?.scrollIntoView({ block: "start" });
  }, [irParaCusto]);

  const tipo = kindFromCategory(category);
  const custos = custosEditados ?? usages;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;

    const valor = precoDigitado(price);
    if (!name.trim()) return setError("Informe o nome do serviço.");
    if (valor === null) return setError("Informe um preço válido.");

    setSaving(true);
    setError(null);
    try {
      await onSave({
        name: name.trim(),
        category,
        description: description.trim(),
        price: valor,
        durationMinutes: Number(duration),
        productUsages: custosEditados,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar o serviço.");
      setSaving(false);
    }
  }

  async function trocarStatus() {
    setAlterandoStatus(true);
    setError(null);
    try {
      await onToggleActive();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao alterar o status do serviço."
      );
    }
    setAlterandoStatus(false);
  }

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4">
      <div
        className="absolute inset-0 bg-foreground/25 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden
      />
      {/* Título e botões ficam parados; só os campos rolam. */}
      <form
        onSubmit={handleSubmit}
        autoComplete="off"
        role="dialog"
        aria-modal="true"
        aria-label={service ? "Editar serviço" : "Novo serviço"}
        className="relative z-10 flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-[0.875rem] border border-border/65 bg-card shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-4">
          <h2 className="text-lg font-semibold text-foreground">
            {service ? "Editar serviço" : "Novo serviço"}
            {service && !service.active && (
              <span className="ml-2 text-sm font-normal text-muted">desativado</span>
            )}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:text-foreground"
            aria-label="Fechar"
          >
            <X size={18} weight={ICON_WEIGHT} aria-hidden />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 pt-1">
          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            <div className="col-span-2 sm:col-span-1">
              <Input
                id="servico-nome"
                label="Nome"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Ex.: Lavagem completa"
              />
            </div>
            <div className="col-span-2 space-y-1.5 sm:col-span-1">
              <p className="label-caps">Tipo</p>
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-background p-1">
                {TIPOS.map((opcao) => (
                  <button
                    key={opcao.id}
                    type="button"
                    aria-pressed={tipo === opcao.id}
                    onClick={() => {
                      // Tocar no tipo que já é não troca "Lavagem" por "Outros".
                      if (opcao.id !== tipo) setCategory(categoryFromKind(opcao.id));
                    }}
                    className={cn(
                      "min-h-10 rounded-md px-3 text-sm font-medium transition-colors sm:min-h-8",
                      tipo === opcao.id
                        ? "bg-primary text-white"
                        : "text-muted hover:text-foreground"
                    )}
                  >
                    {opcao.nome}
                  </button>
                ))}
              </div>
            </div>
            <Input
              id="servico-preco"
              label="Preço"
              prefix="R$"
              inputMode="decimal"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              onBlur={() => {
                const valor = precoDigitado(price);
                if (price.trim() && valor !== null) setPrice(formatMoneyInput(valor));
              }}
              placeholder="150,00"
            />
            <Dropdown
              id="servico-duracao"
              label="Duração"
              value={duration}
              options={opcoesDeDuracao(duracaoInicial)}
              searchable={false}
              onChange={setDuration}
            />
            <div className="col-span-2 space-y-1.5">
              <label htmlFor="servico-descricao" className="label-caps">
                Descrição (opcional)
              </label>
              <textarea
                ref={descricaoRef}
                id="servico-descricao"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="O que o serviço inclui"
                rows={2}
                className="block w-full resize-none overflow-hidden rounded-lg border border-border bg-input px-4 py-2.5 text-base text-foreground placeholder:text-muted/60 transition-colors focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 sm:text-sm"
              />
            </div>
          </div>

          <div ref={custoRef} className="mt-5 scroll-mt-1 border-t border-border/70 pt-4">
            {catalogo === "pronto" ? (
              <ServicePricingFields
                price={precoDigitado(price) ?? 0}
                products={products}
                usages={custos}
                onChange={setCustosEditados}
              />
            ) : (
              <p className="text-sm text-muted">
                {catalogo === "carregando"
                  ? "Carregando os custos..."
                  : "Não consegui carregar os custos agora. Salvar não mexe neles."}
              </p>
            )}
          </div>

          {service && (
            <div className="mt-4 flex flex-wrap justify-center gap-x-4">
              <button
                type="button"
                onClick={() => void trocarStatus()}
                disabled={alterandoStatus}
                className="flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-muted transition-colors hover:text-foreground disabled:opacity-50 sm:min-h-10"
              >
                <Power size={14} weight={ICON_WEIGHT} aria-hidden />
                {service.active ? "Desativar serviço" : "Ativar serviço"}
              </button>
              <button
                type="button"
                onClick={onDelete}
                className="flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-muted transition-colors hover:text-danger sm:min-h-10"
              >
                <Trash size={14} weight={ICON_WEIGHT} aria-hidden />
                Excluir serviço
              </button>
            </div>
          )}
        </div>

        <div className="border-t border-border/70 px-5 py-3">
          {error && (
            <p role="alert" className="mb-2 text-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {service ? "Salvar" : "Cadastrar"}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
