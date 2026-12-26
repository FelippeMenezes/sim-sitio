// Comandos do jogador (construir, demolir) como FUNÇÕES PURAS: recebem o estado
// e o comando e devolvem um estado novo ou um erro. Não acessam banco, rede nem
// relógio, então dá para testar sem subir servidor (veja commands.test.ts).

import {
  BUILDINGS,
  isInsideMap,
  terrainAt,
  tileIndex,
  type BuildPayload,
  type CityState,
  type DemolishPayload,
  type Resources,
} from '@sim-sitio/shared';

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

  return {
    ok: true,
    state: { ...state, tiles, resources: subtract(state.resources, def.cost) },
  };
}

/** Esvazia o tile, se houver algo nele. Demolir não devolve recursos. */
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
  return { ok: true, state: { ...state, tiles } };
}
