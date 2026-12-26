// Testes dos comandos de construir e demolir. Funções puras dispensam mock:
// basta montar um estado, aplicar o comando e conferir o resultado.

import { describe, expect, it } from 'vitest';
import { MAP_SIZE, STARTING_RESOURCES, terrainAt, type CityState, type Terrain } from '@sim-sitio/shared';
import { applyBuild, applyDemolish } from './commands';

/** Monta uma cidade vazia para teste, com campos opcionais sobrescritos. */
function newCity(overrides: Partial<CityState> = {}): CityState {
  return {
    id: '00000000-0000-4000-8000-000000000000',
    name: 'Teste',
    era: 'medieval',
    tick: 0,
    size: MAP_SIZE,
    tiles: Array(MAP_SIZE * MAP_SIZE).fill(null),
    resources: { ...STARTING_RESOURCES },
    population: 0,
    ...overrides,
  };
}

describe('applyBuild', () => {
  it('constrói num tile vazio e cobra o custo', () => {
    const result = applyBuild(newCity(), { x: 2, y: 3, building: 'house' });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.tiles[3 * MAP_SIZE + 2]).toBe('house');
    expect(result.state.resources).toEqual({ gold: 480, food: 100, wood: 90 });
  });

  it('não altera o estado original (função pura)', () => {
    const city = newCity();
    applyBuild(city, { x: 0, y: 0, building: 'road' });

    expect(city.tiles[0]).toBeNull();
    expect(city.resources.gold).toBe(500);
  });

  it('recusa tile ocupado', () => {
    const first = applyBuild(newCity(), { x: 1, y: 1, building: 'road' });
    if (!first.ok) throw new Error('setup falhou');

    const second = applyBuild(first.state, { x: 1, y: 1, building: 'house' });
    expect(second).toEqual({ ok: false, error: 'Esse terreno já está ocupado.' });
  });

  /** O primeiro tile do mapa com o terreno pedido (assim o teste não quebra se o mapa mudar). */
  function findTerrain(terrain: Terrain): { x: number; y: number } {
    for (let y = 0; y < MAP_SIZE; y++) {
      for (let x = 0; x < MAP_SIZE; x++) if (terrainAt(x, y) === terrain) return { x, y };
    }
    throw new Error(`O mapa não tem ${terrain}`);
  }

  it('recusa construir na água, sem cobrar nada', () => {
    const result = applyBuild(newCity(), { ...findTerrain('water'), building: 'road' });
    expect(result).toEqual({ ok: false, error: 'Não dá para construir na água.' });
  });

  it('permite construir onde há árvore', () => {
    expect(applyBuild(newCity(), { ...findTerrain('tree'), building: 'house' }).ok).toBe(true);
  });

  it('recusa fora do mapa', () => {
    expect(applyBuild(newCity(), { x: -1, y: 0, building: 'road' }).ok).toBe(false);
    expect(applyBuild(newCity(), { x: MAP_SIZE, y: 0, building: 'road' }).ok).toBe(false);
  });

  it('recusa quando falta recurso', () => {
    const poor = newCity({ resources: { gold: 10, food: 0, wood: 0 } });
    expect(applyBuild(poor, { x: 0, y: 0, building: 'lumberMill' }).ok).toBe(false);
  });
});

describe('applyDemolish', () => {
  it('esvazia o tile', () => {
    const built = applyBuild(newCity(), { x: 4, y: 4, building: 'farm' });
    if (!built.ok) throw new Error('setup falhou');

    const result = applyDemolish(built.state, { x: 4, y: 4 });
    expect(result.ok && result.state.tiles[4 * MAP_SIZE + 4]).toBeNull();
  });

  it('recusa tile vazio', () => {
    expect(applyDemolish(newCity(), { x: 0, y: 0 }).ok).toBe(false);
  });
});
