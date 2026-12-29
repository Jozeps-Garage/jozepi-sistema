"use client";

import { useEffect, useState } from "react";
import { PencilSimple, Plus, Trash, X } from "@phosphor-icons/react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  createVehicleFormItem,
  VEHICLE_MODAL_EXIT_MS,
  VehicleFormModal,
} from "@/components/clients/vehicle-form-modal";
import { useBodyScrollLock } from "@/lib/utils/body-scroll-lock";
import {
  type Client,
  type ClientFormData,
  type VehicleFormItem,
  emptyClientForm,
} from "@/types/client";
import { formatPhone, normalizeOptionalPhone } from "@/lib/utils/format";
import { describeDocumentProblem, formatDocument } from "@/lib/utils/document";
import { vehicleName } from "@/lib/vehicles/format";

interface ClientFormModalProps {
  open: boolean;
  client?: Client | null;
  onClose: () => void;
  onSave: (data: ClientFormData) => Promise<void>;
}

const CLIENT_MODAL_ICON_WEIGHT = "light" as const;

function getVehicleKey(vehicle: VehicleFormItem, index: number) {
  return vehicle.uiKey ?? vehicle.id ?? `vehicle-${index}`;
}

export function ClientFormModal({
  open,
  client,
  onClose,
  onSave,
}: ClientFormModalProps) {
  const [form, setForm] = useState<ClientFormData>(emptyClientForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removingVehicleKeys, setRemovingVehicleKeys] = useState<Set<string>>(
    new Set()
  );
  const [vehicleModalIndex, setVehicleModalIndex] = useState<number | null>(null);
  const [vehicleDraft, setVehicleDraft] = useState<VehicleFormItem | null>(null);
  const [vehicleModalClosing, setVehicleModalClosing] = useState(false);

  const isEditing = !!client;

  useBodyScrollLock(open);

  useEffect(() => {
    if (open) {
      const nextForm = client
        ? {
            name: client.name,
            phone: formatPhone(client.phone),
            document: client.document ?? "",
            email: client.email ?? "",
            notes: client.notes ?? "",
            vehicles: client.vehicles?.map(createVehicleFormItem) ?? [],
          }
        : emptyClientForm;

      void Promise.resolve().then(() => {
        setForm(nextForm);
        setError(null);
        setRemovingVehicleKeys(new Set());
        setVehicleModalIndex(null);
        setVehicleDraft(null);
        setVehicleModalClosing(false);
      });
    }

    return () => {
      form.vehicles.forEach((v) => {
        if (v.previewUrl1?.startsWith("blob:")) URL.revokeObjectURL(v.previewUrl1);
        if (v.previewUrl2?.startsWith("blob:")) URL.revokeObjectURL(v.previewUrl2);
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, client]);

  if (!open) return null;

  function updateField(
    field: "name" | "phone" | "notes" | "document" | "email",
    value: string
  ) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function openVehicleModal(index: number | null) {
    setVehicleModalClosing(false);
    setVehicleModalIndex(index);
    setVehicleDraft(index === null ? createVehicleFormItem() : form.vehicles[index]);
  }

  function closeVehicleModal() {
    if (!vehicleDraft || vehicleModalClosing) return;

    setVehicleModalClosing(true);
    window.setTimeout(() => {
      setVehicleDraft(null);
      setVehicleModalIndex(null);
      setVehicleModalClosing(false);
    }, VEHICLE_MODAL_EXIT_MS);
  }

  function saveVehicleFromModal(vehicle: VehicleFormItem) {
    setForm((prev) => ({
      ...prev,
      vehicles:
        vehicleModalIndex === null
          ? [...prev.vehicles, vehicle]
          : prev.vehicles.map((item, index) =>
              index === vehicleModalIndex ? vehicle : item
            ),
    }));
  }

  function removeVehicle(index: number) {
    const vehicle = form.vehicles[index];
    const key = getVehicleKey(vehicle, index);

    setRemovingVehicleKeys((prev) => new Set(prev).add(key));

    window.setTimeout(() => {
      setForm((prev) => {
        const vehicleToRemove = prev.vehicles.find(
          (v, i) => getVehicleKey(v, i) === key
        );
        if (vehicleToRemove?.previewUrl1?.startsWith("blob:"))
          URL.revokeObjectURL(vehicleToRemove.previewUrl1);
        if (vehicleToRemove?.previewUrl2?.startsWith("blob:"))
          URL.revokeObjectURL(vehicleToRemove.previewUrl2);

        return {
          ...prev,
          vehicles: prev.vehicles.filter((v, i) => getVehicleKey(v, i) !== key),
        };
      });
      setRemovingVehicleKeys((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }, 180);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const documentProblem = describeDocumentProblem(form.document);
    if (documentProblem) {
      setError(documentProblem);
      setLoading(false);
      return;
    }

    try {
      await onSave({
        ...form,
        phone: normalizeOptionalPhone(form.phone) ?? "",
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar cliente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4"
    >
      <div
        className="absolute inset-0 bg-foreground/25 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden
      />
      {/* Título e botões ficam parados; só os campos rolam. O erro aparece
          junto do botão: no topo ele ficava fora da vista de quem salvou. */}
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label={isEditing ? "Editar cliente" : "Novo cliente"}
        className="relative z-10 flex max-h-[92dvh] w-full max-w-xl flex-col rounded-[0.875rem] border border-border/65 bg-card shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-4">
          <h2 className="text-lg font-semibold text-foreground">
            {isEditing ? "Editar cliente" : "Novo cliente"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:text-foreground"
            aria-label="Fechar"
          >
            <X size={18} weight={CLIENT_MODAL_ICON_WEIGHT} aria-hidden />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 pt-1">
          <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
            <Input
              label="Nome"
              value={form.name}
              onChange={(e) => updateField("name", e.target.value)}
              placeholder="Nome do cliente"
              required
            />

            <Input
              label="Telefone (opcional)"
              type="tel"
              value={form.phone}
              onChange={(e) => updateField("phone", e.target.value)}
              placeholder="(54) 99999-9999"
            />

            {/* O documento não é opcional por capricho: sem ele a prefeitura
                recusa a NFS-e, e aí a nota não sai na hora de faturar. */}
            <Input
              label="CPF ou CNPJ (para nota fiscal)"
              inputMode="numeric"
              value={form.document}
              onChange={(e) => updateField("document", e.target.value)}
              onBlur={(e) => updateField("document", formatDocument(e.target.value))}
              placeholder="000.000.000-00"
            />

            <Input
              label="E-mail (opcional)"
              type="email"
              value={form.email}
              onChange={(e) => updateField("email", e.target.value)}
              placeholder="cliente@email.com"
            />
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between gap-3">
              <p className="label-caps">Veículos</p>
              <button
                type="button"
                onClick={() => openVehicleModal(null)}
                className="-mr-2 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-primary transition-colors hover:bg-background sm:min-h-9"
              >
                <Plus size={14} weight={CLIENT_MODAL_ICON_WEIGHT} aria-hidden />
                Adicionar
              </button>
            </div>

            {form.vehicles.length === 0 ? (
              <p className="text-sm text-muted">Nenhum veículo ainda.</p>
            ) : (
              <ul className="divide-y divide-border/60 rounded-lg border border-border/70">
                {form.vehicles.map((vehicle, index) => {
                  const vehicleKey = getVehicleKey(vehicle, index);
                  const nome = vehicleName(vehicle, "Veículo sem nome");

                  return (
                    <li
                      key={vehicleKey}
                      className={`flex items-center gap-3 py-1.5 pl-3 pr-1 transition-opacity duration-200 ${
                        removingVehicleKeys.has(vehicleKey)
                          ? "pointer-events-none opacity-0"
                          : ""
                      }`}
                    >
                      <p className="min-w-0 flex-1 break-words text-sm font-medium text-foreground">
                        {nome}
                        <span className="ml-2 whitespace-nowrap font-normal text-muted">
                          {vehicle.plate || (
                            <span className="text-warning">sem placa</span>
                          )}
                          {vehicle.year ? ` · ${vehicle.year}` : ""}
                        </span>
                      </p>
                      <div className="flex shrink-0 items-center">
                        <button
                          type="button"
                          onClick={() => openVehicleModal(index)}
                          className="flex h-10 w-10 items-center justify-center rounded-lg text-muted transition-colors hover:bg-background hover:text-foreground sm:h-9 sm:w-9"
                          title="Editar veículo"
                          aria-label={`Editar ${nome}`}
                        >
                          <PencilSimple size={16} weight={CLIENT_MODAL_ICON_WEIGHT} aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeVehicle(index)}
                          className="flex h-10 w-10 items-center justify-center rounded-lg text-muted transition-colors hover:bg-danger/10 hover:text-danger sm:h-9 sm:w-9"
                          title="Tirar veículo"
                          aria-label={`Tirar ${nome}`}
                        >
                          <Trash size={16} weight={CLIENT_MODAL_ICON_WEIGHT} aria-hidden />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="mt-4 space-y-1.5">
            <label htmlFor="cliente-observacoes" className="label-caps">
              Observações
            </label>
            <textarea
              id="cliente-observacoes"
              value={form.notes}
              onChange={(e) => updateField("notes", e.target.value)}
              placeholder="Anotações sobre o cliente"
              rows={2}
              className="w-full resize-none rounded-lg border border-border bg-input px-4 py-2.5 text-base text-foreground placeholder:text-muted/60 transition-colors focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 sm:text-sm"
            />
          </div>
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
            <Button type="submit" variant="primary" loading={loading}>
              {isEditing ? "Salvar" : "Cadastrar"}
            </Button>
          </div>
        </div>
      </form>

      {vehicleDraft && (
        <VehicleFormModal
          key={getVehicleKey(vehicleDraft, vehicleModalIndex ?? form.vehicles.length)}
          client={form.name.trim() ? { name: form.name } : undefined}
          rascunho={vehicleDraft}
          closing={vehicleModalClosing}
          onClose={closeVehicleModal}
          onSave={saveVehicleFromModal}
        />
      )}
    </div>
  );
}
