// Testes da simulação por tick. Os `it.todo` são sugestões de regras para
// transformar em testes de verdade enquanto a simulação é escrita.

import { describe, expect, it } from 'vitest';
import { MAP_SIZE, STARTING_RESOURCES, type CityState } from '@sim-sitio/shared';
import { simulateTick } from './simulation';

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

describe('simulateTick', () => {
  it('avança o contador de ticks', () => {
    expect(simulateTick(newCity()).tick).toBe(1);
  });

  it('não altera o estado original (função pura)', () => {
    const city = newCity();
    simulateTick(city);
    expect(city.tick).toBe(0);
  });

  // ✍️ Sugestões: transforme em testes de verdade enquanto escreve a regra.
  it.todo('cidade vazia não ganha população');
  it.todo('população cresce até a capacidade das casas');
  it.todo('fazendas produzem comida');
  it.todo('cada pessoa consome comida');
  it.todo('sem comida, a população diminui');
  it.todo('população paga imposto em ouro');
  it.todo('serraria produz madeira');
});
