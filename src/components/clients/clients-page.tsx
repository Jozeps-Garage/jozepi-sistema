"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowsDownUp,
  CalendarPlus,
  PencilSimple,
  Plus,
  WhatsappLogo,
} from "@phosphor-icons/react";
import { createClient } from "@/lib/supabase/client";
import { fetchOwnWorkshop } from "@/lib/supabase/current-profile";
import { Header } from "@/components/layout/header";
import { Button } from "@/components/ui/button";
import { CampoDeBusca } from "@/components/ui/campo-de-busca";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ClientFormModal } from "@/components/clients/client-form-modal";
import {
  FICHA_SAIDA_MS,
  FichaDoCliente,
} from "@/components/clients/ficha-do-cliente";
import {
  VEHICLE_MODAL_EXIT_MS,
  VehicleFormModal,
} from "@/components/clients/vehicle-form-modal";
import { combinaComBusca, dataParaBusca } from "@/lib/utils/busca";
import { formatDate, formatPhone, getWhatsAppUrl, normalizeOptionalPhone } from "@/lib/utils/format";
import { onlyDocumentDigits } from "@/lib/utils/document";
import { useAoRegistrarRapido } from "@/lib/utils/registro-rapido";
import {
  ORDENS_DE_CLIENTES,
  ordenarClientes,
  proximaOrdem,
  type OrdemDeClientes,
} from "@/lib/clients/ordem";
import { syncVehicles } from "@/lib/clients/sync-vehicles";
import { vehicleLabel, vehicleName } from "@/lib/vehicles/format";
import { deleteVehiclePhotoByUrl } from "@/lib/supabase/vehicle-photos";
import {
  type Client,
  type ClientFormData,
  type Vehicle,
  type VehicleFormItem,
} from "@/types/client";

const CLIENT_ICON_WEIGHT = "light" as const;

/** Nome, telefone, carros, último serviço, cliente desde e as ações. */
const COLUNAS =
  "@4xl:grid-cols-[minmax(0,1.2fr)_8.25rem_minmax(0,1.4fr)_5.75rem_5.75rem_6.5rem]";
const BOTAO_DA_LINHA =
  "relative z-10 h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-background hover:text-foreground @4xl:h-8 @4xl:w-8";
/** Cliente com cinco carros não pode deixar a linha cinco vezes mais alta. */
const CARROS_NA_LINHA = 2;

/** O carro com a placa: é por ele que se reconhece o cliente na porta. */
function CarrosDoCliente({ vehicles }: { vehicles: Vehicle[] }) {
  if (vehicles.length === 0) {
    return <p className="text-sm text-muted">Sem veículo</p>;
  }
  const aMais = vehicles.length - CARROS_NA_LINHA;
  return (
    <>
      {vehicles.slice(0, CARROS_NA_LINHA).map((vehicle, index) => (
        <p key={vehicle.id} className="flex min-w-0 items-baseline gap-2 text-sm">
          <span className="truncate text-foreground">{vehicleName(vehicle)}</span>
          <span className="shrink-0 text-xs text-muted">
            {vehicle.plate?.trim() || (
              <span className="text-warning">sem placa</span>
            )}
            {aMais > 0 && index === CARROS_NA_LINHA - 1 && ` · mais ${aMais}`}
          </span>
        </p>
      ))}
    </>
  );
}

export function ClientsPage() {
  const [clients, setClients] = useState<Client[]>([]);
  const [lastServiceByClient, setLastServiceByClient] = useState<
    Map<string, string>
  >(new Map());
  const [workshopId, setWorkshopId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [ordem, setOrdem] = useState<OrdemDeClientes>("nome");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  // Só o id: a ficha lê o cliente da lista e mostra na hora o que foi salvo.
  const [fichaId, setFichaId] = useState<string | null>(null);
  const [fichaFechando, setFichaFechando] = useState(false);
  const [vehicleModalClient, setVehicleModalClient] = useState<Client | null>(
    null
  );
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [vehicleModalClosing, setVehicleModalClosing] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deletingVehicleId, setDeletingVehicleId] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<
    | { type: "client"; client: Client }
    | { type: "vehicle"; client: Client; vehicle: Vehicle }
    | null
  >(null);

  const supabase = useMemo(() => createClient(), []);

  const loadClients = useCallback(async () => {
    setLoading(true);

    const { workshopId: profileWorkshopId } = await fetchOwnWorkshop(supabase);

    if (!profileWorkshopId) {
      setLoading(false);
      return;
    }

    setWorkshopId(profileWorkshopId);

    const { data, error } = await supabase
      .from("clients")
      .select(
        "*, vehicles(id, client_id, brand, model, plate, year, photo_url_1, photo_url_2, pre_cadastro)"
      )
      .eq("workshop_id", profileWorkshopId)
      .order("name", { ascending: true });

    if (error) {
      console.error(error);
    } else {
      setClients((data as Client[]) ?? []);
    }

    // Uma consulta só para a oficina inteira: a data do último serviço de cada
    // cliente é o que diz se ele sumiu, e não estava em lugar nenhum da tela.
    const { data: orderRows } = await supabase
      .from("service_orders")
      .select("client_id, completed_at, scheduled_date")
      .eq("workshop_id", profileWorkshopId)
      .eq("status", "finalizada");

    const lastByClient = new Map<string, string>();
    for (const row of (orderRows ?? []) as {
      client_id: string | null;
      completed_at: string | null;
      scheduled_date: string | null;
    }[]) {
      if (!row.client_id) continue;
      const date = (row.completed_at ?? row.scheduled_date ?? "").slice(0, 10);
      if (!date) continue;
      const current = lastByClient.get(row.client_id);
      if (!current || date > current) lastByClient.set(row.client_id, date);
    }
    setLastServiceByClient(lastByClient);

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    void Promise.resolve().then(loadClients);
  }, [loadClients]);

  useAoRegistrarRapido(loadClients);

  const totalVehicles = clients.reduce(
    (total, client) => total + (client.vehicles?.length ?? 0),
    0
  );

  const achados = clients.filter((client) => {
    const vehicles = client.vehicles ?? [];
    const ultimo = lastServiceByClient.get(client.id);
    return combinaComBusca(
      [
        client.name,
        // Com e sem a pontuação: tanto faz como o número foi digitado.
        client.phone && formatPhone(client.phone),
        client.phone?.replace(/\D/g, ""),
        client.document,
        client.email,
        client.notes,
        // O aviso do sino manda para cá quem tem carro sem placa: escrever
        // "sem placa" é o jeito de achar esses clientes.
        ...vehicles.map(
          (vehicle) =>
            `${vehicleName(vehicle)} ${vehicle.plate?.trim() || "sem placa"}`
        ),
        ultimo ? dataParaBusca(ultimo) : "nunca atendido",
        client.pre_cadastro ? "cadastro incompleto" : null,
      ],
      search
    );
  });
  const filteredClients = ordenarClientes(achados, ordem, lastServiceByClient);
  const nomeDaOrdem = ORDENS_DE_CLIENTES.find((item) => item.id === ordem)?.nome;
  const clienteDaFicha = clients.find((client) => client.id === fichaId) ?? null;

  function openCreateModal() {
    setEditingClient(null);
    setModalOpen(true);
  }

  function openEditModal(client: Client) {
    setEditingClient(client);
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditingClient(null);
  }

  function abrirFicha(client: Client) {
    setFichaFechando(false);
    setFichaId(client.id);
  }

  const fecharFicha = useCallback(() => {
    setFichaFechando(true);
    window.setTimeout(() => {
      setFichaId(null);
      setFichaFechando(false);
    }, FICHA_SAIDA_MS);
  }, []);

  function openAddVehicleModal(client: Client) {
    setVehicleModalClosing(false);
    setVehicleModalClient(client);
    setEditingVehicle(null);
  }

  function openEditVehicleModal(client: Client, vehicle: Vehicle) {
    setVehicleModalClosing(false);
    setVehicleModalClient(client);
    setEditingVehicle(vehicle);
  }

  function closeVehicleModal() {
    if (!vehicleModalClient || vehicleModalClosing) return;

    setVehicleModalClosing(true);
    window.setTimeout(() => {
      setVehicleModalClient(null);
      setEditingVehicle(null);
      setVehicleModalClosing(false);
    }, VEHICLE_MODAL_EXIT_MS);
  }

  async function refreshClientVehicles(clientId: string) {
    const { data, error } = await supabase
      .from("vehicles")
      .select("id, client_id, brand, model, plate, year, photo_url_1, photo_url_2")
      .eq("client_id", clientId)
      .order("brand", { ascending: true })
      .order("model", { ascending: true });

    if (error) throw new Error(error.message);

    const vehicles = (data as Vehicle[]) ?? [];
    const updateClientVehicles = (item: Client) =>
      item.id === clientId ? { ...item, vehicles } : item;

    setClients((prev) => prev.map(updateClientVehicles));
  }

  async function handleSaveVehicle(vehicle: VehicleFormItem) {
    if (!workshopId || !vehicleModalClient) {
      throw new Error("Oficina ou cliente não encontrado.");
    }

    if (!vehicle.model.trim()) {
      throw new Error("Preencha o veículo.");
    }

    await syncVehicles(
      supabase,
      workshopId,
      vehicleModalClient.id,
      [vehicle],
      vehicle.id ? [vehicle.id] : []
    );

    // `syncVehicles` já resolve o pré-cadastro pela placa: forçar false aqui
    // apagava o aviso de placa faltando assim que alguém editasse o carro.
    await refreshClientVehicles(vehicleModalClient.id);
  }

  async function handleSave(data: ClientFormData) {
    if (!workshopId) throw new Error("Oficina não encontrada.");

    // Salvar por este formulário é o que "finaliza" um pré-cadastro: o telefone é obrigatório
    // aqui, então quem chegou até o salvar já preencheu o que faltava.
    const payload = {
      name: data.name.trim(),
      phone: normalizeOptionalPhone(data.phone) ?? "",
      // Só dígitos no banco: a máscara é da tela, e comparar documento com
      // ponto e traço nunca dá certo.
      document: onlyDocumentDigits(data.document ?? "") || null,
      email: data.email?.trim() || null,
      notes: data.notes.trim() || null,
      pre_cadastro: false,
    };

    if (editingClient) {
      const { error } = await supabase
        .from("clients")
        .update(payload)
        .eq("id", editingClient.id);

      if (error) throw new Error(error.message);

      await syncVehicles(
        supabase,
        workshopId,
        editingClient.id,
        data.vehicles,
        editingClient.vehicles?.map((v) => v.id) ?? []
      );
    } else {
      const { data: newClient, error } = await supabase
        .from("clients")
        .insert({ ...payload, workshop_id: workshopId })
        .select("id")
        .single();

      if (error) throw new Error(error.message);

      await syncVehicles(supabase, workshopId, newClient.id, data.vehicles);
    }

    await loadClients();
  }

  async function deleteServiceOrdersLinkedToClient(clientId: string) {
    const { data: orders, error: ordersError } = await supabase
      .from("service_orders")
      .select("id")
      .eq("client_id", clientId);

    if (ordersError) throw new Error(ordersError.message);

    const orderIds = (orders ?? []).map((order) => order.id);
    if (orderIds.length === 0) return;

    const { error: deleteOrdersError } = await supabase
      .from("service_orders")
      .delete()
      .in("id", orderIds);

    if (deleteOrdersError) throw new Error(deleteOrdersError.message);
  }

  async function deleteServiceOrdersLinkedToVehicle(vehicleId: string) {
    const { data: orders, error: ordersError } = await supabase
      .from("service_orders")
      .select("id")
      .eq("vehicle_id", vehicleId);

    if (ordersError) throw new Error(ordersError.message);

    const orderIds = (orders ?? []).map((order) => order.id);
    if (orderIds.length === 0) return;

    const { error: deleteOrdersError } = await supabase
      .from("service_orders")
      .delete()
      .in("id", orderIds);

    if (deleteOrdersError) throw new Error(deleteOrdersError.message);
  }

  function handleDelete(client: Client) {
    setDeleteConfirm({ type: "client", client });
  }

  async function executeDeleteClient(client: Client) {
    setDeletingId(client.id);

    try {
      await deleteServiceOrdersLinkedToClient(client.id);

      const vehicles = client.vehicles ?? [];
      await Promise.all(
        vehicles.flatMap((vehicle) => [
          deleteVehiclePhotoByUrl(supabase, vehicle.photo_url_1),
          deleteVehiclePhotoByUrl(supabase, vehicle.photo_url_2),
        ])
      );

      const { error } = await supabase
        .from("clients")
        .delete()
        .eq("id", client.id);

      if (error) throw new Error(error.message);

      setDeleteConfirm(null);
      await loadClients();
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "Erro ao excluir cliente."
      );
    } finally {
      setDeletingId(null);
    }
  }

  function handleDeleteVehicle(client: Client, vehicle: Vehicle) {
    setDeleteConfirm({ type: "vehicle", client, vehicle });
  }

  async function executeDeleteVehicle(client: Client, vehicle: Vehicle) {
    setDeletingVehicleId(vehicle.id);

    try {
      await deleteServiceOrdersLinkedToVehicle(vehicle.id);

      await Promise.all([
        deleteVehiclePhotoByUrl(supabase, vehicle.photo_url_1),
        deleteVehiclePhotoByUrl(supabase, vehicle.photo_url_2),
      ]);

      const { error } = await supabase
        .from("vehicles")
        .delete()
        .eq("id", vehicle.id);

      if (error) throw new Error(error.message);

      const removeVehicleFromClient = (item: Client) =>
        item.id === client.id
          ? {
              ...item,
              vehicles: item.vehicles?.filter((v) => v.id !== vehicle.id) ?? [],
            }
          : item;

      setClients((prev) => prev.map(removeVehicleFromClient));
      setDeleteConfirm(null);
      await loadClients();
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "Erro ao excluir veículo."
      );
    } finally {
      setDeletingVehicleId(null);
    }
  }

  return (
    <>
      <Header
        title="Clientes"
        description={
          loading && clients.length === 0
            ? "\u00a0" // guarda a linha: a lista logo abaixo já diz que carrega
            : `${clients.length} ${clients.length === 1 ? "cliente" : "clientes"} e ${totalVehicles} ${totalVehicles === 1 ? "veículo" : "veículos"}`
        }
        actions={
          <Button variant="primary" onClick={openCreateModal}>
            <Plus size={16} weight={CLIENT_ICON_WEIGHT} aria-hidden />
            Novo cliente
          </Button>
        }
      />

      {clients.length > 0 && (
        <div className="mb-3">
          <CampoDeBusca
            valor={search}
            onChange={setSearch}
            placeholder="Nome, carro, placa ou telefone"
            rotulo="Buscar cliente por nome, carro, placa, telefone ou documento"
            achados={filteredClients.length}
            total={clients.length}
            aoLado={
              // Largura fixa: trocando o nome da ordem, o botão não anda de
              // baixo do dedo de quem está apertando de novo.
              <button
                type="button"
                onClick={() => setOrdem(proximaOrdem)}
                title="Trocar a ordem da lista"
                aria-label={`Ordem da lista: ${nomeDaOrdem}. Trocar`}
                className="flex h-11 w-[9.25rem] shrink-0 items-center gap-2 rounded-lg border border-border/80 bg-card px-3 text-sm font-medium text-foreground transition-colors hover:border-primary/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:h-10"
              >
                <ArrowsDownUp
                  size={16}
                  weight={CLIENT_ICON_WEIGHT}
                  className="shrink-0 text-muted"
                  aria-hidden
                />
                {nomeDaOrdem}
              </button>
            }
          />
        </div>
      )}

      {/* A folga embaixo é do botão "+", que cobria as ações da última linha. */}
      <div className="@container overflow-hidden rounded-[0.875rem] border border-border/65 bg-card shadow-card sm:mb-16">
        {/* Só na primeira carga: trocar a lista por "carregando" depois de
            salvar devolvia a página ao topo. */}
        {loading && clients.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">Carregando clientes...</p>
        ) : clients.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">
            Nenhum cliente ainda. Cadastre o primeiro em Novo cliente.
          </p>
        ) : filteredClients.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">
            Nada encontrado para “{search.trim()}”.
          </p>
        ) : (
          <>
            <div
              className={`hidden items-center gap-x-4 border-b border-border/70 px-5 py-3 text-xs font-medium text-muted @4xl:grid ${COLUNAS}`}
            >
              <span>Cliente</span>
              <span>Telefone</span>
              <span>Veículos</span>
              <span>Último serviço</span>
              <span>Cliente desde</span>
              <span className="text-right">Ações</span>
            </div>
            {filteredClients.map((client) => {
              const lastService = lastServiceByClient.get(client.id);

              return (
                <article
                  key={client.id}
                  className={`relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-border/60 px-4 py-3 transition-colors last:border-b-0 hover:bg-background/60 @4xl:px-5 @4xl:py-2.5 ${COLUNAS}`}
                >
                  <div className="min-w-0">
                    {/* A linha inteira abre a ficha: a área do botão se
                        estende por cima dela, e os outros botões ficam acima. */}
                    <h2 className="text-base font-semibold text-foreground @4xl:text-sm">
                      <button
                        type="button"
                        onClick={() => abrirFicha(client)}
                        className="block w-full truncate text-left after:absolute after:inset-0 focus:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-accent/40"
                        aria-label={`Abrir ficha de ${client.name}`}
                      >
                        {client.name}
                      </button>
                    </h2>
                    {client.pre_cadastro && (
                      <p className="text-xs font-medium text-warning">
                        Cadastro incompleto
                      </p>
                    )}
                    {client.notes && (
                      <p className="hidden truncate text-xs text-muted @4xl:block">
                        {client.notes}
                      </p>
                    )}
                    <div className="mt-0.5 @4xl:hidden">
                      <CarrosDoCliente vehicles={client.vehicles ?? []} />
                      <p className="mt-0.5 text-xs text-muted">
                        {/* Aqui só cabe uma data: a que está ordenando. */}
                        {ordem === "desde"
                          ? `Cliente desde ${formatDate(client.created_at)}`
                          : lastService
                            ? `Último serviço em ${formatDate(lastService)}`
                            : "Nunca atendido"}
                      </p>
                    </div>
                  </div>

                  <p className="hidden truncate text-sm tabular-nums text-foreground @4xl:block">
                    {client.phone ? (
                      formatPhone(client.phone)
                    ) : (
                      <span className="text-muted">Sem telefone</span>
                    )}
                  </p>
                  <div className="hidden min-w-0 @4xl:block">
                    <CarrosDoCliente vehicles={client.vehicles ?? []} />
                  </div>
                  <p className="hidden text-sm tabular-nums text-foreground @4xl:block">
                    {lastService ? (
                      formatDate(lastService)
                    ) : (
                      <span className="text-muted">Nunca</span>
                    )}
                  </p>
                  <p className="hidden text-sm tabular-nums text-foreground @4xl:block">
                    {formatDate(client.created_at)}
                  </p>

                  {/* No celular só o WhatsApp; o resto está na ficha. */}
                  <div className="-mr-2 flex items-center justify-end">
                    {client.phone && (
                      <a
                        href={getWhatsAppUrl(client.phone)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`flex ${BOTAO_DA_LINHA}`}
                        title="Abrir conversa no WhatsApp"
                        aria-label={`WhatsApp de ${client.name}`}
                      >
                        <WhatsappLogo size={18} weight={CLIENT_ICON_WEIGHT} aria-hidden />
                      </a>
                    )}
                    <Link
                      href={`/agenda?clientId=${client.id}`}
                      className={`hidden @4xl:flex ${BOTAO_DA_LINHA}`}
                      title="Agendar"
                      aria-label={`Agendar com ${client.name}`}
                    >
                      <CalendarPlus size={16} weight={CLIENT_ICON_WEIGHT} aria-hidden />
                    </Link>
                    <button
                      type="button"
                      onClick={() => openEditModal(client)}
                      className={`hidden @4xl:flex ${BOTAO_DA_LINHA}`}
                      title="Editar cliente"
                      aria-label={`Editar ${client.name}`}
                    >
                      <PencilSimple size={16} weight={CLIENT_ICON_WEIGHT} aria-hidden />
                    </button>
                  </div>
                </article>
              );
            })}
          </>
        )}
      </div>

      <ClientFormModal
        open={modalOpen}
        client={editingClient}
        onClose={closeModal}
        onSave={handleSave}
      />

      <ConfirmDialog
        open={deleteConfirm?.type === "client"}
        title="Excluir cliente"
        description={
          deleteConfirm?.type === "client"
            ? `Deseja excluir "${deleteConfirm.client.name}"? Agendamentos e veículos vinculados também serão removidos.`
            : ""
        }
        confirmLabel="Excluir cliente"
        loading={Boolean(deletingId)}
        onCancel={() => {
          if (!deletingId) setDeleteConfirm(null);
        }}
        onConfirm={() => {
          if (deleteConfirm?.type === "client") {
            void executeDeleteClient(deleteConfirm.client);
          }
        }}
      />

      <ConfirmDialog
        open={deleteConfirm?.type === "vehicle"}
        title="Excluir veículo"
        description={
          deleteConfirm?.type === "vehicle"
            ? `Deseja excluir ${vehicleLabel(deleteConfirm.vehicle)}? Agendamentos vinculados também serão removidos.`
            : ""
        }
        confirmLabel="Excluir veículo"
        loading={Boolean(deletingVehicleId)}
        onCancel={() => {
          if (!deletingVehicleId) setDeleteConfirm(null);
        }}
        onConfirm={() => {
          if (deleteConfirm?.type === "vehicle") {
            void executeDeleteVehicle(deleteConfirm.client, deleteConfirm.vehicle);
          }
        }}
      />

      {vehicleModalClient && (
        <VehicleFormModal
          key={editingVehicle?.id ?? vehicleModalClient.id}
          client={vehicleModalClient}
          vehicle={editingVehicle}
          closing={vehicleModalClosing}
          onClose={closeVehicleModal}
          onSave={handleSaveVehicle}
        />
      )}

      {clienteDaFicha && (
        <FichaDoCliente
          client={clienteDaFicha}
          ultimoServico={lastServiceByClient.get(clienteDaFicha.id)}
          fechando={fichaFechando}
          excluindoVeiculoId={deletingVehicleId}
          onFechar={fecharFicha}
          onEditar={() => openEditModal(clienteDaFicha)}
          onExcluir={() => handleDelete(clienteDaFicha)}
          onAdicionarVeiculo={() => openAddVehicleModal(clienteDaFicha)}
          onEditarVeiculo={(vehicle) => openEditVehicleModal(clienteDaFicha, vehicle)}
          onExcluirVeiculo={(vehicle) => handleDeleteVehicle(clienteDaFicha, vehicle)}
        />
      )}
    </>
  );
}
