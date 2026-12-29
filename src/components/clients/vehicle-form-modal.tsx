"use client";

import { useEffect, useState } from "react";
import { X } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ModelAutocomplete } from "@/components/clients/model-autocomplete";
import { useBodyScrollLock } from "@/lib/utils/body-scroll-lock";
import { vehicleEditableName } from "@/lib/vehicles/format";
import {
  emptyVehicle,
  type Vehicle,
  type VehicleFormItem,
} from "@/types/client";

export const VEHICLE_MODAL_EXIT_MS = 180;

export function createVehicleFormItem(vehicle?: Vehicle | null): VehicleFormItem {
  if (vehicle) {
    return {
      uiKey: vehicle.id,
      id: vehicle.id,
      // O nome inteiro vai para o campo editável; a marca deixa de existir
      // separada, senão ela volta grudada na frente a cada gravação.
      brand: "",
      model: vehicleEditableName(vehicle),
      plate: vehicle.plate ?? "",
      year: vehicle.year ? String(vehicle.year) : "",
      photoUrl1: vehicle.photo_url_1,
      photoUrl2: vehicle.photo_url_2,
      photoFile1: null,
      photoFile2: null,
      previewUrl1: vehicle.photo_url_1,
      previewUrl2: vehicle.photo_url_2,
      removePhoto1: false,
      removePhoto2: false,
    };
  }

  return {
    ...emptyVehicle,
    uiKey:
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `vehicle-${Date.now()}-${Math.random()}`,
  };
}

/**
 * O carro do cliente. Serve para o que já está salvo (`vehicle`) e para o que
 * ainda está só no formulário do cliente (`rascunho`): eram duas telas iguais.
 */
export function VehicleFormModal({
  client,
  vehicle,
  rascunho,
  closing,
  onClose,
  onSave,
}: {
  client?: { name: string };
  vehicle?: Vehicle | null;
  rascunho?: VehicleFormItem;
  closing: boolean;
  onClose: () => void;
  onSave: (vehicle: VehicleFormItem) => void | Promise<void>;
}) {
  const [form, setForm] = useState<VehicleFormItem>(
    () => rascunho ?? createVehicleFormItem(vehicle)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isEditing = Boolean(vehicle || rascunho?.id || rascunho?.model);

  useBodyScrollLock(true);

  useEffect(() => {
    return () => {
      if (form.previewUrl1?.startsWith("blob:")) URL.revokeObjectURL(form.previewUrl1);
      if (form.previewUrl2?.startsWith("blob:")) URL.revokeObjectURL(form.previewUrl2);
    };
  }, [form.previewUrl1, form.previewUrl2]);

  function updateVehicle(patch: Partial<VehicleFormItem>) {
    setForm((prev) => ({ ...prev, ...patch }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!form.model.trim()) {
      setError("Preencha o veículo.");
      return;
    }

    setSaving(true);
    try {
      await onSave(form);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar veículo.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6"
    >
      <div
        className={`absolute inset-0 bg-foreground/25 backdrop-blur-sm ${
          closing ? "vehicle-modal-overlay-exit" : "vehicle-modal-overlay-enter"
        }`}
        onClick={onClose}
        aria-hidden
      />
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label={isEditing ? "Editar veículo" : "Adicionar veículo"}
        className={`relative w-full max-w-lg rounded-[0.875rem] border border-border/65 bg-card p-5 shadow-2xl ${
          closing ? "vehicle-modal-card-exit" : "vehicle-modal-card-enter"
        }`}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-foreground">
              {isEditing ? "Editar veículo" : "Adicionar veículo"}
            </h2>
            {client?.name && (
              <p className="mt-0.5 truncate text-sm text-muted">{client.name}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:text-foreground"
            aria-label="Fechar"
          >
            <X size={18} weight="light" aria-hidden />
          </button>
        </div>

        {/* O ano segue no estado, sem campo. A marca não: ela é parte do nome
            que o campo abaixo edita por inteiro. */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <ModelAutocomplete
            label="Veículo"
            brand={form.brand}
            value={form.model}
            onChange={(model) => updateVehicle({ model })}
            placeholder="Ex.: S10 branca"
          />
          <Input
            label="Placa (opcional)"
            value={form.plate}
            onChange={(event) =>
              updateVehicle({ plate: event.target.value.toUpperCase() })
            }
            placeholder="ABC-1D23"
          />
        </div>

        {error && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            {isEditing ? "Salvar veículo" : "Adicionar veículo"}
          </Button>
        </div>
      </form>

      <style>{`
        @media (prefers-reduced-motion: no-preference) {
          .vehicle-modal-overlay-enter {
            animation: vehicle-modal-fade 220ms ease-out both;
          }

          .vehicle-modal-overlay-exit {
            animation: vehicle-modal-fade-out ${VEHICLE_MODAL_EXIT_MS}ms ease-in both;
            pointer-events: none;
          }

          .vehicle-modal-card-enter {
            animation: vehicle-modal-card-enter 240ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
          }

          .vehicle-modal-card-exit {
            animation: vehicle-modal-card-exit ${VEHICLE_MODAL_EXIT_MS}ms ease-in both;
            pointer-events: none;
          }
        }

        @keyframes vehicle-modal-fade {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        @keyframes vehicle-modal-fade-out {
          to { opacity: 0; }
        }

        @keyframes vehicle-modal-card-enter {
          from { opacity: 0; transform: translateY(14px) scale(0.96); }
        }

        @keyframes vehicle-modal-card-exit {
          to { opacity: 0; transform: translateY(10px) scale(0.97); }
        }
      `}</style>
    </div>
  );
}
