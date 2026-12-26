// Única ponte entre o jogo e o banco: converte linhas do Prisma em CityState
// e vice-versa. O resto do servidor não sabe que o Prisma existe (parecido
// com isolar o ActiveRecord num service no Rails).

import {
  MAP_SIZE,
  STARTING_RESOURCES,
  type CityState,
  type Era,
  type Resident,
  type Resources,
  type Tile,
} from '@sim-sitio/shared';
import { prisma } from '../db';
import type { City } from '../generated/prisma/client';

/** Converte uma linha da tabela City no formato usado pelo jogo. */
function toState(row: City): CityState {
  return {
    id: row.id,
    name: row.name,
    era: row.era as Era,
    tick: row.tick,
    size: row.mapSize,
    tiles: row.tiles as Tile[],
    resources: row.resources as unknown as Resources,
    residents: row.residents as unknown as Resident[],
  };
}

/** Busca uma cidade pelo id. Devolve null se não existir. */
export async function findCity(id: string): Promise<CityState | null> {
  const row = await prisma.city.findUnique({ where: { id } });
  return row ? toState(row) : null;
}

/** Cria uma cidade nova com mapa vazio e recursos iniciais. */
export async function createCity(name: string): Promise<CityState> {
  const row = await prisma.city.create({
    data: {
      name,
      mapSize: MAP_SIZE,
      tiles: Array<Tile>(MAP_SIZE * MAP_SIZE).fill(null),
      resources: { ...STARTING_RESOURCES },
    },
  });
  return toState(row);
}

/** Grava o estado atual da cidade no banco (snapshot completo). */
export async function saveCity(state: CityState): Promise<void> {
  await prisma.city.update({
    where: { id: state.id },
    data: {
      era: state.era,
      tick: state.tick,
      tiles: state.tiles,
      resources: { ...state.resources },
      // Objetos novos: o tipo JSON do Prisma não aceita interfaces direto.
      residents: state.residents.map((r) => ({ ...r, home: { ...r.home }, work: r.work && { ...r.work } })),
      // Repetida só para consultar o banco sem abrir o JSON. O jogo usa `residents`.
      population: state.residents.length,
    },
  });
}
