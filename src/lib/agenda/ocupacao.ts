import { BUSINESS_END_TIME, timeSlots } from "./constants";
import {
  addDays,
  appointmentOccursOnDate,
  dateKey,
  getAppointmentEndDate,
  getDailyTimeWindow,
  getDateRangeKeys,
  isTimeInRange,
  parseLocalDate,
  timeToMinutes,
} from "./utils";

/** O que basta saber de um agendamento para dizer quando ele ocupa vaga. */
export interface Permanencia {
  id: string;
  date: string;
  endDate: string;
  startTime: string;
  endTime: string;
}

/** A saída pode ser na hora de fechar; a chegada, não. */
export const horariosDeSaida = [...timeSlots, BUSINESS_END_TIME];

/**
 * De que horas a que horas o carro está na loja **neste dia**.
 *
 * Quem chega às 13h e sai às 8h do dia seguinte ocupa a tarde do primeiro dia
 * e a primeira hora do segundo. Comparar as duas horas sem olhar o dia dava
 * um intervalo ao contrário, e o carro sumia da ocupação.
 */
export function janelaDoDia(item: Permanencia, dia: string) {
  return getDailyTimeWindow(
    dia,
    item.date,
    getAppointmentEndDate(item),
    item.startTime,
    item.endTime
  );
}

/** Quantos carros estão na loja neste dia e hora. */
export function vagasOcupadas(
  agendamentos: readonly Permanencia[],
  dia: string,
  hora: string,
  ignorarId?: string | null
) {
  return agendamentos.filter((item) => {
    if (item.id === ignorarId || !appointmentOccursOnDate(item, dia)) return false;
    const [inicio, fim] = janelaDoDia(item, dia);
    return isTimeInRange(hora, inicio, fim);
  }).length;
}

/** Em algum momento da permanência a loja já está cheia? */
export function semVaga(
  agendamentos: readonly Permanencia[],
  nova: Omit<Permanencia, "id">,
  capacidade: number,
  ignorarId?: string | null
) {
  return getDateRangeKeys(nova.date, nova.endDate).some((dia) => {
    const [inicio, fim] = janelaDoDia({ ...nova, id: "" }, dia);
    return timeSlots.some(
      (hora) =>
        isTimeInRange(hora, inicio, fim) &&
        vagasOcupadas(agendamentos, dia, hora, ignorarId) >= capacidade
    );
  });
}

/** A saída vem depois da chegada, contando o dia. */
export function saidaDepoisDaChegada(nova: Omit<Permanencia, "id">) {
  if (nova.endDate !== nova.date) return nova.endDate > nova.date;
  return timeToMinutes(nova.endTime) > timeToMinutes(nova.startTime);
}

/** Muda o dia da chegada e leva a saída junto, com os mesmos dias de loja. */
export function moverChegada(date: string, endDate: string, novaData: string) {
  if (!novaData) return { date: novaData, endDate };
  const dias = date && endDate > date ? getDateRangeKeys(date, endDate).length - 1 : 0;
  return {
    date: novaData,
    endDate: dateKey(addDays(parseLocalDate(novaData), dias)),
  };
}
