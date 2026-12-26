// Cidade de mentira para os testes das regras: monta o mapa a partir de um
// desenho em texto e avança o tempo sem esperar.

import { MAP_SIZE, STARTING_RESOURCES, type CityState, type Resident, type Tile } from '@sim-sitio/shared';
import { simulateTick } from './simulation';

const LETTERS: Record<string, Tile> = { r: 'road', h: 'house', f: 'farm', m: 'lumberMill' };

/** Cidade para teste. `rows` desenha o canto do mapa: h casa, r estrada, f fazenda, m serraria. */
export function newCity(rows: string[] = [], overrides: Partial<CityState> = {}): CityState {
  const tiles: Tile[] = Array<Tile>(MAP_SIZE * MAP_SIZE).fill(null);
  rows.forEach((row, y) => [...row].forEach((c, x) => (tiles[y * MAP_SIZE + x] = LETTERS[c] ?? null)));
  return {
    id: '00000000-0000-4000-8000-000000000000',
    name: 'Teste',
    era: 'medieval',
    tick: 0,
    size: MAP_SIZE,
    tiles,
    resources: { ...STARTING_RESOURCES },
    residents: [],
    ...overrides,
  };
}

/** `count` moradores sem função na casa (x, y). */
export function peopleAt(x: number, y: number, count: number, overrides: Partial<Resident> = {}): Resident[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    home: { x, y },
    job: null,
    work: null,
    shiftStart: 0,
    ...overrides,
  }));
}

/** Avança a cidade por N ticks. */
export function runTicks(city: CityState, ticks: number): CityState {
  let state = city;
  for (let i = 0; i < ticks; i++) state = simulateTick(state);
  return state;
}
