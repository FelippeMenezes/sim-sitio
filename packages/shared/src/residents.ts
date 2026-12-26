// Moradores: quem são, onde moram, no que trabalham e em que ponto do turno
// estão. Fica no `shared` porque o servidor usa o turno para pagar a produção e
// o navegador usa o MESMO cálculo para mostrar quem trabalha e quem descansa.

import { TICKS_PER_MINUTE } from './city';

/** Funções que o jogador pode dar a um morador. São também o tipo do local de trabalho. */
export const JOB_TYPES = ['farm', 'lumberMill'] as const;
export type JobType = (typeof JOB_TYPES)[number];

/** Turno: conta desde a saída de casa. */
export const WORK_TICKS = 10 * TICKS_PER_MINUTE;
/** Descanso: conta desde a saída do trabalho. */
export const REST_TICKS = 2 * TICKS_PER_MINUTE;
const CYCLE_TICKS = WORK_TICKS + REST_TICKS;

/** Um lugar no mapa, em tiles. */
export interface Place {
  x: number;
  y: number;
}

/** Um morador da cidade. */
export interface Resident {
  id: number;
  home: Place;
  /** A função escolhida pelo jogador (null = nenhuma). */
  job: JobType | null;
  /**
   * Onde ele trabalha. O servidor escolhe o local mais perto com vaga e estrada
   * até a casa. Null com `job` preenchido = esperando vaga ou estrada.
   */
  work: Place | null;
  /** Tick em que começa (ou começou) o 1º turno neste trabalho. Pode ser no futuro: ainda descansa. */
  shiftStart: number;
}

/** O que o morador está fazendo. */
export type Activity = 'idle' | 'working' | 'resting';

/** Há quantos ticks ele saiu de casa neste ciclo. Null se ainda não começou ou não tem onde trabalhar. */
export function shiftElapsed(resident: Resident, tick: number): number | null {
  if (!resident.work || tick < resident.shiftStart) return null;
  return (tick - resident.shiftStart) % CYCLE_TICKS;
}

/** Trabalhando, descansando ou parado. */
export function activityAt(resident: Resident, tick: number): Activity {
  if (!resident.work) return 'idle';
  const elapsed = shiftElapsed(resident, tick);
  return elapsed !== null && elapsed < WORK_TICKS ? 'working' : 'resting';
}

/** Este tick é o fim de um turno (hora de entregar a produção)? */
export function finishesShift(resident: Resident, tick: number): boolean {
  return shiftElapsed(resident, tick) === WORK_TICKS;
}

/**
 * A partir de quando ele pode começar em outro trabalho. Quem está descansando
 * termina o descanso antes: senão, trocar de função seria um jeito de pular os
 * 2 minutos.
 */
export function freeFrom(resident: Resident, tick: number): number {
  const elapsed = shiftElapsed(resident, tick);
  if (elapsed === null) return Math.max(tick, resident.shiftStart);
  return elapsed < WORK_TICKS ? tick : tick + CYCLE_TICKS - elapsed;
}
