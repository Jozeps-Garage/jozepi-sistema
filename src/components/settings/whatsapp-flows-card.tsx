"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { MessageSquareText, Plus, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SettingsCollapsibleCard } from "@/components/settings/settings-collapsible-card";
import { createClient } from "@/lib/supabase/client";
import { fetchOwnWorkshop } from "@/lib/supabase/current-profile";
import {
  comValorMinimo,
  outrasCondicoes,
  valorMinimoDe,
} from "@/lib/whatsapp/conditions";

/**
 * As mensagens automáticas da oficina.
 *
 * Antes eram seis caixas fixas, escritas no código, todas abertas ao mesmo
 * tempo — seis textareas, seis prévias e dezoito botões numa tela só — e não
 * havia como criar outra nem apagar nenhuma. O banco nunca teve essa limitação:
 * `whatsapp_flows` já guarda um `name` por mensagem e é único por
 * (oficina, gatilho, nome), ou seja, sempre aceitou várias no mesmo gatilho.
 * Era a tela que amarrava tudo a um nome só, "padrão".
 *
 * Agora é uma lista: cada mensagem mostra para que serve e quando dispara, e
 * se abre uma de cada vez para editar. Dá para adicionar e excluir.
 *
 * O que continua fechado é o gatilho: quem dispara é o código, então a oficina
 * escolhe entre os gatilhos que existem — não inventa um.
 */

type WhatsappEvent =
  | "agendamento_criado"
  | "agendamento_reagendado"
  | "agendamento_cancelado"
  | "lembrete_vespera"
  | "pos_servico"
  | "manutencao";

interface Flow {
  id: string | null;
  event: WhatsappEvent;
  name: string;
  body: string;
  active: boolean;
  offset_minutes: number;
  conditions: Record<string, unknown>;
}

const GATILHOS: {
  event: WhatsappEvent;
  titulo: string;
  quando: string;
  prazo: "nenhum" | "antes" | "depois";
  padraoMinutos: number;
  finalidade: string;
  padrao: string;
}[] = [
  {
    event: "agendamento_criado",
    titulo: "Agendamento criado",
    quando: "Assim que a ordem é agendada.",
    prazo: "nenhum",
    padraoMinutos: 0,
    finalidade: "Confirmar o agendamento",
    padrao:
      "oi {{cliente}}, tudo certo! agendamos o {{veiculo}} para {{data}} às {{hora}} aqui na {{oficina}}. qualquer coisa é só chamar por aqui.",
  },
  {
    event: "agendamento_reagendado",
    titulo: "Agendamento remarcado",
    quando: "Quando a data ou a hora mudam.",
    prazo: "nenhum",
    padraoMinutos: 0,
    finalidade: "Avisar da remarcação",
    padrao:
      "oi {{cliente}}, remarcamos o {{veiculo}} para {{data}} às {{hora}}. se esse horário não ficar bom, me avisa que a gente ajusta.",
  },
  {
    event: "agendamento_cancelado",
    titulo: "Agendamento cancelado",
    quando: "Quando a ordem é cancelada.",
    prazo: "nenhum",
    padraoMinutos: 0,
    finalidade: "Avisar do cancelamento",
    padrao:
      "oi {{cliente}}, cancelamos o agendamento do {{veiculo}} que estava marcado para {{data}}. quando quiser remarcar, é só falar.",
  },
  {
    event: "lembrete_vespera",
    titulo: "Lembrete antes do horário",
    quando: "Antes do horário agendado.",
    prazo: "antes",
    padraoMinutos: 1440,
    finalidade: "Lembrar do horário",
    padrao:
      "oi {{cliente}}, passando pra lembrar do {{veiculo}} amanhã às {{hora}}. se precisar remarcar, me avisa que a gente resolve.",
  },
  {
    event: "pos_servico",
    titulo: "Depois do serviço",
    quando: "Depois que a ordem é finalizada.",
    prazo: "depois",
    padraoMinutos: 1440,
    finalidade: "Saber se ficou tudo certo",
    padrao:
      "oi {{cliente}}, tudo certo com o {{veiculo}}? qualquer coisa que tenha ficado fora do esperado, me chama que a gente resolve.",
  },
  {
    event: "manutencao",
    titulo: "Lembrete de manutenção",
    quando: "Bastante tempo depois da última finalização.",
    prazo: "depois",
    padraoMinutos: 129600,
    finalidade: "Chamar o cliente de volta",
    padrao:
      "oi {{cliente}}, já faz um tempo desde a última passada do {{veiculo}} aqui na {{oficina}}. quer deixar ele novo de novo? é só dizer o dia.",
  },
];

const VARIAVEIS = ["cliente", "veiculo", "placa", "servico", "data", "hora", "oficina"];

const EXEMPLO_VALORES: Record<string, string> = {
  cliente: "João",
  veiculo: "Honda Civic",
  placa: "ABC1D23",
  servico: "Polimento",
  data: "14/03",
  hora: "09:00",
  oficina: "Oficina",
};

function gatilhoDe(event: WhatsappEvent) {
  return GATILHOS.find((g) => g.event === event) ?? GATILHOS[0];
}

/**
 * O nome que a tela antiga gravava em tudo.
 *
 * Ela só editava um fluxo por gatilho e chamava todos de "padrão", então as
 * mensagens já salvas chegam aqui com esse nome. Como rótulo não diz nada —
 * uma lista de quatro "padrão" —, mostramos no lugar a finalidade sugerida do
 * gatilho, e ao abrir para editar o campo já vem preenchido com ela, para o
 * nome de verdade ser gravado no primeiro salvamento.
 */
const NOME_HERDADO = "padrão";

function finalidadeVisivel(flow: Flow) {
  return flow.name.trim().toLowerCase() === NOME_HERDADO
    ? gatilhoDe(flow.event).finalidade
    : flow.name;
}

/** O rascunho nunca carrega o nome herdado: sai dele já na abertura. */
function paraEdicao(flow: Flow): Flow {
  return { ...flow, name: finalidadeVisivel(flow) };
}

function preview(body: string): string {
  return body
    .replace(/\{\{([a-z_]+)\}\}/g, (_, chave: string) => EXEMPLO_VALORES[chave] ?? "")
    .trim();
}

/**
 * O prazo é guardado em minutos, mas ninguém configura em minutos.
 *
 * O campo pedia "minutos depois de finalizar" e o lembrete de manutenção
 * queria 129600 ali. Agora são duas peças: um número e a unidade. O banco
 * continua recebendo minutos — a conversão é só na tela.
 */
const UNIDADES = [
  { chave: "minutos", rotulo: "minutos", fator: 1 },
  { chave: "horas", rotulo: "horas", fator: 60 },
  { chave: "dias", rotulo: "dias", fator: 1440 },
] as const;

type Unidade = (typeof UNIDADES)[number]["chave"];

/** A maior unidade que divide certo: 1440 vira "1 dia", 90 vira "1 hora e meia" não cabe, fica "90 minutos". */
function decompor(minutos: number): { valor: number; unidade: Unidade } {
  if (minutos > 0 && minutos % 1440 === 0) {
    return { valor: minutos / 1440, unidade: "dias" };
  }
  if (minutos > 0 && minutos % 60 === 0) {
    return { valor: minutos / 60, unidade: "horas" };
  }
  return { valor: minutos, unidade: "minutos" };
}

function paraMinutos(valor: number, unidade: Unidade) {
  const fator = UNIDADES.find((u) => u.chave === unidade)?.fator ?? 1;
  // 525600 é o teto que o banco aceita (um ano).
  return Math.min(525600, Math.max(0, Math.round(valor * fator)));
}

/** 1440 minutos é "1 dia", não "1440". Quem configura pensa em dias. */
function emLinguagemHumana(minutos: number): string {
  if (minutos === 0) return "na hora";
  if (minutos % 1440 === 0) {
    const dias = minutos / 1440;
    return dias === 1 ? "1 dia" : `${dias} dias`;
  }
  if (minutos % 60 === 0) {
    const horas = minutos / 60;
    return horas === 1 ? "1 hora" : `${horas} horas`;
  }
  return minutos === 1 ? "1 minuto" : `${minutos} minutos`;
}

/** Como a lista resume quando a mensagem sai. */
function resumoDoPrazo(flow: Flow) {
  const g = gatilhoDe(flow.event);
  const quando = emLinguagemHumana(flow.offset_minutes);
  const base =
    g.prazo === "nenhum"
      ? g.titulo
      : g.prazo === "antes"
        ? `${g.titulo} · ${quando} antes`
        : `${g.titulo} · ${quando} depois`;
  const minimo = valorMinimoDe(flow.conditions);
  // O corte precisa aparecer na lista: é a diferença entre "não está indo"
  // e "não está indo nestes casos".
  return minimo ? `${base} · só acima de ${dinheiro.format(minimo)}` : base;
}

const dinheiro = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function novaMensagem(event: WhatsappEvent): Flow {
  const g = gatilhoDe(event);
  return {
    id: null,
    event,
    name: g.finalidade,
    body: g.padrao,
    active: false,
    offset_minutes: g.padraoMinutos,
    conditions: {},
  };
}

export function WhatsappFlowsCard() {
  const supabase = useMemo(() => createClient(), []);
  const [workshopId, setWorkshopId] = useState<string | null>(null);
  const [flows, setFlows] = useState<Flow[]>([]);
  const [loading, setLoading] = useState(true);
  const [conectado, setConectado] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** A mensagem aberta para edição: uma de cada vez. */
  const [rascunho, setRascunho] = useState<Flow | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [testando, setTestando] = useState(false);
  const [excluindo, setExcluindo] = useState<Flow | null>(null);

  const carregar = useCallback(async () => {
    setLoading(true);
    const { workshopId: id, error: profileError } = await fetchOwnWorkshop(supabase);
    if (profileError || !id) {
      setError(profileError?.message ?? "Oficina não encontrada.");
      setLoading(false);
      return;
    }
    setWorkshopId(id);

    // O botão de teste só faz sentido com um número conectado.
    const { data: conexao } = await supabase
      .from("whatsapp_connections")
      .select("state")
      .eq("workshop_id", id)
      .maybeSingle();
    setConectado(conexao?.state === "open");

    const { data, error: queryError } = await supabase
      .from("whatsapp_flows")
      .select("id, event, name, body, active, offset_minutes, conditions")
      .eq("workshop_id", id)
      .order("event");

    if (queryError) setError(queryError.message);
    else setFlows((data ?? []) as Flow[]);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function salvar() {
    if (!workshopId || !rascunho) return;
    if (!rascunho.name.trim()) {
      setError("Diga para que serve esta mensagem.");
      return;
    }
    if (!rascunho.body.trim()) {
      setError("Escreva a mensagem antes de salvar.");
      return;
    }

    setSalvando(true);
    setError(null);
    setMessage(null);

    const payload = {
      workshop_id: workshopId,
      event: rascunho.event,
      name: rascunho.name.trim(),
      body: rascunho.body.trim(),
      active: rascunho.active,
      offset_minutes: rascunho.offset_minutes,
      conditions: rascunho.conditions ?? {},
      updated_at: new Date().toISOString(),
    };

    const resposta = rascunho.id
      ? await supabase
          .from("whatsapp_flows")
          .update(payload)
          .eq("id", rascunho.id)
          .select("id, event, name, body, active, offset_minutes, conditions")
          .single()
      : await supabase
          .from("whatsapp_flows")
          .insert(payload)
          .select("id, event, name, body, active, offset_minutes, conditions")
          .single();

    if (resposta.error) {
      // O banco não deixa duas com o mesmo nome no mesmo gatilho.
      setError(
        resposta.error.code === "23505"
          ? "Já existe uma mensagem com essa finalidade neste gatilho. Dê outro nome."
          : resposta.error.message
      );
      setSalvando(false);
      return;
    }

    const salva = resposta.data as Flow;
    setFlows((atual) => {
      const resto = atual.filter((f) => f.id !== salva.id);
      return [...resto, salva].sort(
        (a, b) => a.event.localeCompare(b.event) || a.name.localeCompare(b.name, "pt-BR")
      );
    });
    setRascunho(null);
    setMessage("Mensagem salva.");
    setSalvando(false);
  }

  async function confirmarExclusao() {
    if (!excluindo?.id) {
      setExcluindo(null);
      return;
    }
    const alvo = excluindo;
    setError(null);
    const { error: deleteError } = await supabase
      .from("whatsapp_flows")
      .delete()
      .eq("id", alvo.id);

    if (deleteError) {
      setError(deleteError.message);
    } else {
      setFlows((atual) => atual.filter((f) => f.id !== alvo.id));
      setMessage("Mensagem excluída.");
      if (rascunho?.id === alvo.id) setRascunho(null);
    }
    setExcluindo(null);
  }

  /** Liga e desliga direto da lista, sem abrir a mensagem. */
  async function alternarAtiva(flow: Flow) {
    if (!flow.id) return;
    const novoValor = !flow.active;
    setFlows((atual) =>
      atual.map((f) => (f.id === flow.id ? { ...f, active: novoValor } : f))
    );
    const { error: updateError } = await supabase
      .from("whatsapp_flows")
      .update({ active: novoValor, updated_at: new Date().toISOString() })
      .eq("id", flow.id);

    if (updateError) {
      setError(updateError.message);
      setFlows((atual) =>
        atual.map((f) => (f.id === flow.id ? { ...f, active: flow.active } : f))
      );
    }
  }

  // Manda a prévia para o próprio número conectado. Não precisa salvar antes:
  // testa o texto que está na tela.
  async function testar() {
    const texto = preview(rascunho?.body ?? "");
    if (!texto) {
      setError("Escreva a mensagem antes de testar.");
      return;
    }
    setTestando(true);
    setError(null);
    setMessage(null);
    const { error: fnError } = await supabase.functions.invoke("whatsapp", {
      body: { action: "test", text: texto },
    });
    if (fnError) setError(fnError.message);
    else setMessage("Teste enviado para o número conectado.");
    setTestando(false);
  }

  const gatilhoDoRascunho = rascunho ? gatilhoDe(rascunho.event) : null;
  const prazo = decompor(rascunho?.offset_minutes ?? 0);

  return (
    <SettingsCollapsibleCard
      icon={<MessageSquareText className="h-5 w-5" />}
      title="Mensagens automáticas"
      description="O que o WhatsApp da oficina envia, e quando. Só as ativas são enviadas."
    >
      {loading ? (
        <p className="text-sm text-muted">Carregando...</p>
      ) : (
        <div className="space-y-4">
          {flows.length === 0 && !rascunho && (
            <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted">
              Nenhuma mensagem automática ainda. Adicione a primeira abaixo — ela
              já vem com um texto pronto, que você edita à vontade.
            </p>
          )}

          {flows.length > 0 && (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {flows.map((flow) => (
                <li
                  key={flow.id ?? flow.name}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center"
                >
                  <label className="flex shrink-0 items-center gap-2 text-xs text-muted">
                    <input
                      type="checkbox"
                      checked={flow.active}
                      onChange={() => void alternarAtiva(flow)}
                      className="h-4 w-4 rounded border-border"
                      aria-label={`${flow.active ? "Desativar" : "Ativar"} ${finalidadeVisivel(flow)}`}
                    />
                    {flow.active ? "Ativa" : "Parada"}
                  </label>

                  <button
                    type="button"
                    onClick={() => setRascunho(paraEdicao(flow))}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-sm font-semibold text-foreground">
                      {finalidadeVisivel(flow)}
                    </p>
                    <p className="truncate text-xs text-muted">{resumoDoPrazo(flow)}</p>
                    <p className="mt-1 truncate text-xs text-muted/80">
                      {preview(flow.body)}
                    </p>
                  </button>

                  <div className="flex shrink-0 items-center gap-2">
                    <Button variant="ghost" onClick={() => setRascunho(paraEdicao(flow))}>
                      Editar
                    </Button>
                    <button
                      type="button"
                      onClick={() => setExcluindo(flow)}
                      className="rounded-lg p-2 text-muted transition-colors hover:bg-danger/10 hover:text-danger"
                      title={`Excluir ${finalidadeVisivel(flow)}`}
                      aria-label={`Excluir ${finalidadeVisivel(flow)}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {!rascunho && (
            <Button
              variant="secondary"
              onClick={() => setRascunho(novaMensagem("agendamento_criado"))}
              className="gap-2"
            >
              <Plus className="h-4 w-4" />
              Adicionar mensagem
            </Button>
          )}

          {rascunho && gatilhoDoRascunho && (
            <div className="space-y-4 rounded-lg border border-primary/40 bg-background p-4">
              <p className="text-sm font-semibold text-foreground">
                {rascunho.id ? "Editar mensagem" : "Nova mensagem"}
              </p>

              <Input
                label="Para que serve"
                value={rascunho.name}
                maxLength={60}
                placeholder="Ex.: Lembrar do horário"
                onChange={(ev) => setRascunho({ ...rascunho, name: ev.target.value })}
              />

              <label className="block text-xs font-semibold uppercase tracking-wide text-muted">
                Quando enviar
                <select
                  value={rascunho.event}
                  onChange={(ev) => {
                    const event = ev.target.value as WhatsappEvent;
                    const g = gatilhoDe(event);
                    setRascunho({
                      ...rascunho,
                      event,
                      // Trocar de gatilho muda o que o prazo significa; o valor
                      // antigo não quer dizer a mesma coisa no novo.
                      offset_minutes: g.padraoMinutos,
                    });
                  }}
                  className="mt-1 w-full rounded-md border border-border bg-card px-3 py-2 text-sm font-normal normal-case tracking-normal text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  {GATILHOS.map((g) => (
                    <option key={g.event} value={g.event}>
                      {g.titulo} — {g.quando}
                    </option>
                  ))}
                </select>
              </label>

              {gatilhoDoRascunho.prazo !== "nenhum" && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {gatilhoDoRascunho.prazo === "antes"
                      ? "Quanto tempo antes do horário"
                      : "Quanto tempo depois de finalizar"}
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={525600}
                      value={prazo.valor}
                      aria-label={
                        gatilhoDoRascunho.prazo === "antes"
                          ? "Quanto tempo antes"
                          : "Quanto tempo depois"
                      }
                      onChange={(ev) =>
                        setRascunho({
                          ...rascunho,
                          offset_minutes: paraMinutos(
                            Number(ev.target.value) || 0,
                            prazo.unidade
                          ),
                        })
                      }
                      className="w-24 rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                    <select
                      value={prazo.unidade}
                      aria-label="Unidade do prazo"
                      onChange={(ev) =>
                        setRascunho({
                          ...rascunho,
                          // Mantém o número e troca o que ele significa: quem
                          // escreveu "2" e muda para dias quer dois dias.
                          offset_minutes: paraMinutos(
                            prazo.valor,
                            ev.target.value as Unidade
                          ),
                        })
                      }
                      className="rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                    >
                      {UNIDADES.map((u) => (
                        <option key={u.chave} value={u.chave}>
                          {u.rotulo}
                        </option>
                      ))}
                    </select>
                    <span className="text-xs text-muted">
                      {gatilhoDoRascunho.prazo === "antes" ? "antes" : "depois"}
                    </span>
                  </div>
                </div>
              )}

              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Só enviar acima de
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1">
                    <span className="text-sm text-muted">R$</span>
                    <input
                      type="number"
                      min={0}
                      step="10"
                      placeholder="sem limite"
                      aria-label="Valor mínimo da ordem"
                      value={valorMinimoDe(rascunho.conditions) ?? ""}
                      onChange={(ev) => {
                        const n = Number(ev.target.value);
                        setRascunho({
                          ...rascunho,
                          conditions: comValorMinimo(
                            rascunho.conditions,
                            Number.isFinite(n) && n > 0 ? n : null
                          ),
                        });
                      }}
                      className="w-32 rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                  <p className="text-xs text-muted">
                    {valorMinimoDe(rascunho.conditions)
                      ? "Ordens abaixo disso não recebem esta mensagem."
                      : "Em branco, vai para todas as ordens."}
                  </p>
                </div>
                {outrasCondicoes(rascunho.conditions).length > 0 && (
                  <p className="mt-2 text-xs text-muted">
                    Esta mensagem tem outras regras gravadas que esta tela não
                    edita ({outrasCondicoes(rascunho.conditions).join(", ")}).
                    Elas continuam valendo.
                  </p>
                )}
              </div>

              <label className="block text-xs font-semibold uppercase tracking-wide text-muted">
                Mensagem
                <textarea
                  value={rascunho.body}
                  onChange={(ev) => setRascunho({ ...rascunho, body: ev.target.value })}
                  rows={3}
                  maxLength={1000}
                  className="mt-1 w-full rounded-md border border-border bg-card px-3 py-2 text-sm font-normal normal-case tracking-normal text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </label>

              <div className="flex flex-wrap gap-2">
                {VARIAVEIS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() =>
                      setRascunho({ ...rascunho, body: `${rascunho.body}{{${v}}}` })
                    }
                    className="rounded bg-card px-2 py-1 text-xs text-foreground transition-colors hover:bg-primary hover:text-white"
                    title={`Inserir o ${v} do cliente`}
                  >
                    {`{{${v}}}`}
                  </button>
                ))}
              </div>

              {rascunho.body.trim() && (
                <div className="rounded-md bg-card px-3 py-2">
                  <p className="mb-1 text-xs uppercase tracking-wide text-muted">
                    Como o cliente vê
                  </p>
                  <p className="whitespace-pre-wrap text-sm text-foreground">
                    {preview(rascunho.body)}
                  </p>
                </div>
              )}

              <label className="flex items-center gap-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={rascunho.active}
                  onChange={(ev) =>
                    setRascunho({ ...rascunho, active: ev.target.checked })
                  }
                  className="h-4 w-4 rounded border-border"
                />
                Enviar esta mensagem automaticamente
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={() => void salvar()} loading={salvando}>
                  Salvar
                </Button>
                <Button variant="ghost" onClick={() => setRascunho(null)}>
                  Cancelar
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => void testar()}
                  loading={testando}
                  disabled={!conectado}
                  title={
                    conectado
                      ? "Envia esta mensagem para o próprio número conectado"
                      : "Conecte o WhatsApp da oficina para poder testar"
                  }
                  className="gap-2"
                >
                  <Send className="h-4 w-4" />
                  Enviar teste
                </Button>
              </div>
            </div>
          )}

          {error && <p className="text-sm text-danger">{error}</p>}
          {message && <p className="text-sm text-success">{message}</p>}

          <p className="text-xs text-muted">
            Nada é enviado para cliente marcado como &quot;não receber WhatsApp&quot;, nem fora da
            janela de horário da oficina. Mensagens para o mesmo cliente são espaçadas
            automaticamente.
          </p>
        </div>
      )}

      {excluindo && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/45 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Excluir ${finalidadeVisivel(excluindo)}`}
            className="w-full max-w-md rounded-lg border border-border bg-card p-5 shadow-2xl"
          >
            <h3 className="text-sm font-semibold text-foreground">
              Excluir &quot;{finalidadeVisivel(excluindo)}&quot;
            </h3>
            <p className="mt-2 text-sm text-muted">
              Esta mensagem deixa de existir e não será mais enviada. As que já
              foram enviadas aos clientes não são afetadas.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setExcluindo(null)}>
                Cancelar
              </Button>
              <Button
                onClick={() => void confirmarExclusao()}
                className="bg-danger text-white hover:opacity-90"
              >
                Excluir
              </Button>
            </div>
          </div>
        </div>
      )}
    </SettingsCollapsibleCard>
  );
}
