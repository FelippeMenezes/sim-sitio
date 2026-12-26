// Comandos do jogador (construir, demolir, dar função) como FUNÇÕES PURAS: recebem o estado
// e o comando e devolvem um estado novo ou um erro. Não acessam banco, rede nem
// relógio, então dá para testar sem subir servidor (veja commands.test.ts).

import {
  BUILDINGS,
  CHEAT_AMOUNT,
  WORKPLACES,
  cheatAt,
  freeFrom,
  isInsideMap,
  terrainAt,
  tileIndex,
  type AssignJobPayload,
  type BuildPayload,
  type CityState,
  type DemolishPayload,
  type Resources,
  type SendToWorkPayload,
  type TouchTreePayload,
} from '@sim-sitio/shared';
import { assignWorkplaces, hasRoadBetween } from './jobs';
import { addResident } from './simulation';

/** Resultado de um comando: estado novo ou mensagem de erro. */
export type CommandOutcome =
  | { ok: true; state: CityState }
  | { ok: false; error: string };

/** Diz se há recursos suficientes para pagar `cost`. */
function canAfford(resources: Resources, cost: Partial<Resources>): boolean {
  return (Object.keys(cost) as (keyof Resources)[]).every(
    (key) => resources[key] >= (cost[key] ?? 0),
  );
}

/** Devolve um NOVO objeto de recursos já descontado o custo. */
function subtract(resources: Resources, cost: Partial<Resources>): Resources {
  return {
    gold: resources.gold - (cost.gold ?? 0),
    food: resources.food - (cost.food ?? 0),
    wood: resources.wood - (cost.wood ?? 0),
  };
}

/**
 * Constrói no tile se ele estiver dentro do mapa, vazio, em terra firme, e se
 * houver recursos.
 * Cobra o custo da construção.
 */
export function applyBuild(state: CityState, cmd: BuildPayload): CommandOutcome {
  if (!isInsideMap(state.size, cmd.x, cmd.y)) {
    return { ok: false, error: 'Fora do mapa.' };
  }

  const index = tileIndex(state.size, cmd.x, cmd.y);
  if (state.tiles[index] !== null) {
    return { ok: false, error: 'Esse terreno já está ocupado.' };
  }

  // Árvore não impede: ela é derrubada pela obra. Só a água bloqueia.
  if (terrainAt(cmd.x, cmd.y) === 'water') {
    return { ok: false, error: 'Não dá para construir na água.' };
  }

  const def = BUILDINGS[cmd.building];
  if (!canAfford(state.resources, def.cost)) {
    return { ok: false, error: `Recursos insuficientes para ${def.name}.` };
  }

  const tiles = state.tiles.slice();
  tiles[index] = cmd.building;

  // Uma estrada ou um local de trabalho novo pode dar serviço a quem esperava.
  return {
    ok: true,
    state: assignWorkplaces({ ...state, tiles, resources: subtract(state.resources, def.cost) }),
  };
}

/**
 * Esvazia o tile, se houver algo nele. Demolir não devolve recursos. Os
 * moradores de uma casa demolida deixam a cidade, e quem perdeu o trabalho ou o
 * caminho até ele procura outro da mesma função.
 */
export function applyDemolish(state: CityState, cmd: DemolishPayload): CommandOutcome {
  if (!isInsideMap(state.size, cmd.x, cmd.y)) {
    return { ok: false, error: 'Fora do mapa.' };
  }

  const index = tileIndex(state.size, cmd.x, cmd.y);
  if (state.tiles[index] === null) {
    return { ok: false, error: 'Não há nada para demolir aqui.' };
  }

  const tiles = state.tiles.slice();
  tiles[index] = null;
  const residents = state.residents.filter(({ home }) => home.x !== cmd.x || home.y !== cmd.y);
  return {
    ok: true,
    state: assignWorkplaces({
      ...state,
      tiles,
      residents: residents.length === state.residents.length ? state.residents : residents,
    }),
  };
}

/**
 * Dá ou troca a função de um morador. Sem vaga ou sem estrada, a escolha fica
 * guardada e ele começa assim que der.
 */
export function applyAssignJob(state: CityState, cmd: AssignJobPayload): CommandOutcome {
  const resident = state.residents.find(({ id }) => id === cmd.residentId);
  if (!resident) return { ok: false, error: 'Esse morador não está mais na cidade.' };
  if (resident.job === cmd.job) return { ok: true, state };

  const residents = state.residents.map((r) => (r === resident ? { ...r, job: cmd.job } : r));
  return { ok: true, state: assignWorkplaces({ ...state, residents }) };
}

/**
 * Manda um morador trabalhar no local que o jogador apontou. A função sai do tipo
 * da construção. Ao contrário de applyAssignJob, aqui o pedido é por UM lugar: se
 * ele não serve, nada muda e o jogador fica sabendo o motivo.
 */
export function applySendToWork(state: CityState, cmd: SendToWorkPayload): CommandOutcome {
  const { size, tiles, tick } = state;
  const resident = state.residents.find(({ id }) => id === cmd.residentId);
  if (!resident) return { ok: false, error: 'Esse morador não está mais na cidade.' };

  const job = isInsideMap(size, cmd.x, cmd.y) ? tiles[tileIndex(size, cmd.x, cmd.y)] : null;
  if (job !== 'farm' && job !== 'lumberMill') {
    return { ok: false, error: 'Aqui não há trabalho: leve o morador a uma fazenda ou serraria.' };
  }

  const isHere = ({ work }: typeof resident) => work?.x === cmd.x && work.y === cmd.y;
  if (isHere(resident)) return { ok: true, state }; // já trabalha aqui: não perde o turno
  const { name } = BUILDINGS[job];
  if (state.residents.filter(isHere).length >= WORKPLACES[job].slots) {
    return { ok: false, error: `${name} sem vaga.` };
  }
  const work = { x: cmd.x, y: cmd.y };
  if (!hasRoadBetween(tiles, size, resident.home, work)) {
    return { ok: false, error: `Falta uma estrada ligando a casa dele a esta ${name.toLowerCase()}.` };
  }

  const moved = { ...resident, job, work, shiftStart: freeFrom(resident, tick) };
  const residents = state.residents.map((r) => (r === resident ? moved : r));
  // A vaga que ele deixou pode servir a quem esperava.
  return { ok: true, state: assignWorkplaces({ ...state, residents }) };
}

/**
 * Toque numa árvore. As quatro especiais (veja cheats.ts no shared) dão recurso
 * ou morador; as outras não fazem nada. Se construíram em cima, a árvore não
 * está mais lá.
 */
export function applyTouchTree(state: CityState, cmd: TouchTreePayload): CommandOutcome {
  const cheat = cheatAt(cmd.x, cmd.y);
  if (!cheat || state.tiles[tileIndex(state.size, cmd.x, cmd.y)] !== null) return { ok: true, state };

  if (cheat === 'resident') {
    const next = addResident(state);
    return next ? { ok: true, state: next } : { ok: false, error: 'Não há casa com vaga.' };
  }
  const resources = { ...state.resources, [cheat]: state.resources[cheat] + CHEAT_AMOUNT };
  return { ok: true, state: { ...state, resources } };
}
