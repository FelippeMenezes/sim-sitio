// Tipos do "estado da cidade": o formato que o servidor simula,
// salva no banco e envia ao navegador.

import type { Resident } from './residents';

/** Lado do mapa em tiles (48 × 48). */
export const MAP_SIZE = 48;

/** Intervalo entre dois ticks de simulação, em milissegundos. */
export const TICK_MS = 2000;
/** As regras são escritas em minutos. Derivar do TICK_MS mantém o ritmo se ele mudar. */
export const TICKS_PER_MINUTE = 60_000 / TICK_MS;

/** De quanto em quanto tempo pode chegar um morador, e a comida que precisa haver no estoque. */
export const ARRIVAL_TICKS = 5 * TICKS_PER_MINUTE;
export const ARRIVAL_MIN_FOOD = 10;

/** Quanto dura um dia. Hoje, um dia de verdade: 24 horas com a cidade ativa. */
export const DAY_TICKS = 24 * 60 * TICKS_PER_MINUTE;
/** Quanta comida cada morador consome por dia. */
export const FOOD_PER_RESIDENT_PER_DAY = 10;

/** Eras do jogo. O MVP tem só a medieval; as outras entram depois. */
export const ERAS = ['medieval'] as const;
export type Era = (typeof ERAS)[number];

export const BUILDING_TYPES = ['road', 'house', 'farm', 'lumberMill'] as const;
/** Tipos de construção existentes na era medieval. */
export type BuildingType = (typeof BUILDING_TYPES)[number];

/** Um tile vazio é `null`. */
export type Tile = BuildingType | null;

/** Estoque de recursos de uma cidade. */
export interface Resources {
  gold: number;
  food: number;
  wood: number;
}

/** Estado completo de uma cidade: o que o servidor simula, salva e envia. */
export interface CityState {
  id: string;
  name: string;
  era: Era;
  /** Quantos ticks (passos de simulação) já rodaram. */
  tick: number;
  size: number;
  /**
   * Mapa como array plano, não matriz: o tile (x, y) fica em `y * size + x`.
   * Ocupa menos memória e vira JSON de forma simples.
   */
  tiles: Tile[];
  resources: Resources;
  /** Quem mora na cidade. A população é o tamanho desta lista. */
  residents: Resident[];
}

/** Converte a coordenada (x, y) na posição do tile dentro do array plano `tiles`. */
export function tileIndex(size: number, x: number, y: number): number {
  return y * size + x;
}

/** Diz se (x, y) são inteiros dentro dos limites do mapa. Protege contra coordenadas vindas da rede. */
export function isInsideMap(size: number, x: number, y: number): boolean {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < size && y < size;
}
