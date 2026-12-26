// Simulação da cidade: o que acontece sozinho a cada tick (fim de turno,
// comida consumida e morador novo). Os números ficam no `shared`; aqui fica só
// a regra que os usa.

import {
  ARRIVAL_MIN_FOOD,
  ARRIVAL_TICKS,
  DAY_TICKS,
  FOOD_PER_RESIDENT_PER_DAY,
  HOUSE_CAPACITY,
  WORKPLACES,
  finishesShift,
  tileIndex,
  type CityState,
  type Place,
  type Resident,
  type Resources,
} from '@sim-sitio/shared';

/** De quanto em quanto tempo cada morador come 1 de comida (o dia dividido pelas 10). */
const MEAL_TICKS = DAY_TICKS / FOOD_PER_RESIDENT_PER_DAY;

/** Soma ao estoque o que entregou cada morador que terminou o turno neste tick. */
function collectShifts(resources: Resources, residents: readonly Resident[], tick: number): Resources {
  const next = { ...resources };
  for (const resident of residents) {
    if (!resident.job || !finishesShift(resident, tick)) continue;
    const { gold = 0, food = 0, wood = 0 } = WORKPLACES[resident.job].yieldPerShift;
    next.gold += gold;
    next.food += food;
    next.wood += wood;
  }
  return next;
}

/**
 * A casa com mais lugar sobrando, ou null se estiverem todas cheias. Preferir a
 * mais vazia espalha os moradores, em vez de lotar uma casa por vez.
 */
function emptiestHouse(state: CityState): Place | null {
  const living = new Map<number, number>();
  for (const { home } of state.residents) {
    const index = tileIndex(state.size, home.x, home.y);
    living.set(index, (living.get(index) ?? 0) + 1);
  }
  let best: number | null = null;
  let fewest = HOUSE_CAPACITY;
  state.tiles.forEach((tile, index) => {
    const count = living.get(index) ?? 0;
    if (tile === 'house' && count < fewest) {
      best = index;
      fewest = count;
    }
  });
  return best === null ? null : { x: best % state.size, y: Math.floor(best / state.size) };
}

/** Põe um morador novo, sem função, na casa mais vazia. Null se não há vaga. */
export function addResident(state: CityState): CityState | null {
  const home = emptiestHouse(state);
  if (!home) return null;
  const id = state.residents.reduce((max, r) => Math.max(max, r.id), 0) + 1;
  const newcomer: Resident = { id, home, job: null, work: null, shiftStart: state.tick };
  return { ...state, residents: [...state.residents, newcomer] };
}

/**
 * Avança a cidade um tick (TICK_MS). Função PURA: devolve um estado novo e não
 * mexe no recebido. `residents` só muda de referência quando a lista muda.
 *
 * A ordem importa: receber a produção, comer e só então ver se chega alguém.
 */
export function simulateTick(state: CityState): CityState {
  const tick = state.tick + 1;
  const resources = collectShifts(state.resources, state.residents, tick);

  if (tick % MEAL_TICKS === 0) {
    resources.food = Math.max(0, resources.food - state.residents.length);
  }

  const next = { ...state, tick, resources };
  if (tick % ARRIVAL_TICKS !== 0 || resources.food < ARRIVAL_MIN_FOOD) return next;
  return addResident(next) ?? next;
}
