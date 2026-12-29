"use client";

import { useRef, useState } from "react";
import { MagnifyingGlass, Trash } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Janela } from "@/components/ui/janela";
import {
  formatCnpj,
  isValidCnpj,
  lookupCnpj,
  onlyCnpjDigits,
} from "@/lib/cnpj/lookup";
import type { Supplier } from "@/lib/suppliers/fornecedor";
import { formatPhone, normalizeOptionalPhone } from "@/lib/utils/format";

export type DadosDoFornecedor = Omit<Supplier, "id" | "category">;

const VAZIO: DadosDoFornecedor = {
  name: "",
  tradeName: "",
  contactName: "",
  phone: "",
  email: "",
  document: "",
  cityState: "",
  address: "",
  zipCode: "",
  notes: "",
};

const TOM = {
  ok: "text-muted",
  aviso: "text-warning",
  erro: "text-danger",
} as const;

export function SupplierFormModal({
  supplier,
  onClose,
  onSave,
  onDelete,
}: {
  supplier: Supplier | null;
  onClose: () => void;
  onSave: (dados: DadosDoFornecedor) => Promise<void>;
  onDelete: () => void;
}) {
  const [form, setForm] = useState<DadosDoFornecedor>(() =>
    supplier
      ? { ...supplier, phone: supplier.phone ? formatPhone(supplier.phone) : "" }
      : VAZIO
  );
  const [consultando, setConsultando] = useState(false);
  const [aviso, setAviso] = useState<{ tom: keyof typeof TOM; texto: string } | null>(
    null
  );
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // O CNPJ já salvo não dispara busca sozinho.
  const ultimoCnpjRef = useRef(onlyCnpjDigits(supplier?.document ?? ""));

  const mudar = (patch: Partial<DadosDoFornecedor>) =>
    setForm((atual) => ({ ...atual, ...patch }));

  async function buscarCnpj(cnpj: string) {
    ultimoCnpjRef.current = onlyCnpjDigits(cnpj);
    setAviso(null);
    setConsultando(true);
    try {
      const dados = await lookupCnpj(cnpj);
      // A consulta preenche o que está vazio; o que já foi digitado manda.
      setForm((atual) => ({
        ...atual,
        document: dados.cnpj,
        name: atual.name.trim() || dados.razaoSocial,
        tradeName: atual.tradeName.trim() || dados.nomeFantasia,
        phone: atual.phone.trim() || dados.telefone,
        email: atual.email.trim() || dados.email,
        cityState: atual.cityState.trim() || dados.cidadeUf,
        address: atual.address.trim() || dados.endereco,
        zipCode: atual.zipCode.trim() || dados.cep,
      }));
      setAviso(
        dados.ativa
          ? { tom: "ok", texto: `${dados.razaoSocial}: dados preenchidos.` }
          : {
              tom: "aviso",
              texto: `${dados.razaoSocial}: situação ${dados.situacao.toLowerCase()} na Receita.`,
            }
      );
    } catch (err) {
      setAviso({
        tom: "erro",
        texto: err instanceof Error ? err.message : "Não foi possível consultar.",
      });
    }
    setConsultando(false);
  }

  function digitarCnpj(digitado: string) {
    const digitos = onlyCnpjDigits(digitado);
    setAviso(null);
    // Completou os 14 e os dígitos batem: busca sem esperar o clique.
    if (digitos !== ultimoCnpjRef.current && isValidCnpj(digitos)) {
      mudar({ document: formatCnpj(digitos) });
      void buscarCnpj(digitos);
      return;
    }
    mudar({ document: digitado });
    if (digitos.length < 14) ultimoCnpjRef.current = "";
  }

  async function salvar() {
    if (!form.name.trim()) return setErro("Informe o nome do fornecedor.");
    let telefone: string | null;
    try {
      telefone = normalizeOptionalPhone(form.phone);
    } catch (err) {
      return setErro(
        err instanceof Error ? err.message : "Informe um telefone válido com DDD."
      );
    }

    setSalvando(true);
    setErro(null);
    try {
      await onSave({ ...form, phone: telefone ?? "" });
    } catch (err) {
      setErro(
        err instanceof Error ? err.message : "Não foi possível salvar o fornecedor."
      );
      setSalvando(false);
    }
  }

  const campo = (
    chave: keyof DadosDoFornecedor,
    label: string,
    extra: { placeholder?: string; type?: string; inputMode?: "tel" | "numeric" } = {}
  ) => (
    <Input
      id={`fornecedor-${chave}`}
      label={label}
      value={form[chave]}
      onChange={(event) => mudar({ [chave]: event.target.value })}
      {...extra}
    />
  );

  return (
    <Janela
      titulo={supplier ? "Editar fornecedor" : "Novo fornecedor"}
      erro={erro}
      salvando={salvando}
      rotuloDeSalvar={supplier ? "Salvar" : "Cadastrar"}
      larga
      onClose={onClose}
      onSubmit={() => void salvar()}
    >
      <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <Input
                id="fornecedor-document"
                label="CNPJ"
                inputMode="numeric"
                value={form.document}
                onChange={(event) => digitarCnpj(event.target.value)}
                onBlur={() => mudar({ document: formatCnpj(form.document) })}
                placeholder="00.000.000/0001-00"
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              loading={consultando}
              disabled={!form.document.trim()}
              onClick={() => void buscarCnpj(form.document)}
            >
              <MagnifyingGlass size={16} weight="light" aria-hidden />
              Buscar
            </Button>
          </div>
          <p className={`mt-1.5 text-xs ${TOM[aviso?.tom ?? "ok"]}`}>
            {aviso?.texto ?? "Digite o CNPJ e os dados da empresa vêm sozinhos."}
          </p>
        </div>
        {campo("name", "Razão social")}
        {campo("tradeName", "Nome fantasia (opcional)")}
        {campo("contactName", "Contato (opcional)", { placeholder: "Com quem você fala" })}
        {campo("phone", "Telefone (opcional)", {
          placeholder: "(51) 99999-9999",
          inputMode: "tel",
        })}
        {campo("email", "E-mail (opcional)", { type: "email" })}
        {campo("cityState", "Cidade/UF (opcional)")}
        {campo("address", "Endereço (opcional)")}
        {campo("zipCode", "CEP (opcional)", { inputMode: "numeric" })}
        <div className="space-y-1.5 sm:col-span-2">
          <label htmlFor="fornecedor-notas" className="label-caps">
            Observações (opcional)
          </label>
          <textarea
            id="fornecedor-notas"
            value={form.notes}
            onChange={(event) => mudar({ notes: event.target.value })}
            rows={2}
            placeholder="Condições de pagamento, entrega..."
            className="block w-full rounded-lg border border-border bg-input px-4 py-2.5 text-base text-foreground placeholder:text-muted/60 transition-colors focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 sm:text-sm"
          />
        </div>
      </div>
      {supplier && (
        <div className="mt-3 flex justify-center">
          <button
            type="button"
            onClick={onDelete}
            className="flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-muted transition-colors hover:text-danger sm:min-h-10"
          >
            <Trash size={14} weight="light" aria-hidden />
            Excluir fornecedor
          </button>
        </div>
      )}
    </Janela>
  );
}
