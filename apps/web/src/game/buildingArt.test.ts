// Testes da escolha de quadro das animações, do catálogo de arte e da
// variante da estrada (reta, curva, ponta ou cruzamento).

import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, type Tile } from '@sim-sitio/shared';
import { BUILDING_ART, EMPTY, OCCUPIED, animationFrame, tileVariant, variantNeighbors } from './buildingArt';
import { roadConnections } from './roadArt';

describe('animationFrame', () => {
  it('construção de 1 quadro fica sempre no quadro 0', () => {
    for (let tick = 0; tick < 10; tick++) expect(animationFrame(tick, 3, 5, 1)).toBe(0);
  });

  it('avança um quadro por tick e volta ao início no fim do ciclo', () => {
    const frames = [0, 1, 2, 3, 4].map((tick) => animationFrame(tick, 0, 0, 4));
    expect(frames).toEqual([0, 1, 2, 3, 0]);
  });

  it('vizinhos ficam desencontrados (onda de vento), mas na mesma diagonal andam juntos', () => {
    expect(animationFrame(0, 1, 0, 4)).not.toBe(animationFrame(0, 0, 0, 4));
    expect(animationFrame(7, 2, 3, 4)).toBe(animationFrame(7, 3, 2, 4));
  });

  it('fica dentro do ciclo mesmo com tick e coordenadas grandes', () => {
    const frame = animationFrame(1_000_000, 47, 47, 4);
    expect(frame).toBeGreaterThanOrEqual(0);
    expect(frame).toBeLessThan(4);
  });
});

describe('BUILDING_ART', () => {
  it('toda construção do catálogo tem arte com pelo menos 1 quadro', () => {
    for (const type of BUILDING_TYPES) expect(BUILDING_ART[type].frames(0)).toBeGreaterThanOrEqual(1);
  });

  it.each(['house', 'farm', 'lumberMill'] as const)('%s fica parada vazia e animada com gente', (type) => {
    expect(BUILDING_ART[type].frames(EMPTY)).toBe(1);
    expect(BUILDING_ART[type].frames(OCCUPIED)).toBeGreaterThan(1);
  });

  it('estrada sozinha fica parada; ligada a outra, é animada', () => {
    expect(BUILDING_ART.road.frames(0)).toBe(1);
    expect(BUILDING_ART.road.frames(1)).toBeGreaterThan(1);
    expect(BUILDING_ART.road.frames(15)).toBeGreaterThan(1);
  });
});

/** Monta um mapa 3×3 a partir de um desenho em texto: "r" é estrada. */
function map3(rows: string[]): Tile[] {
  return rows.join('').split('').map((c) => (c === 'r' ? 'road' : c === 'h' ? 'house' : null));
}

describe('tileVariant (estrada)', () => {
  // Lembrete dos bits: 1 = y-1, 2 = x+1, 4 = y+1, 8 = x-1.

  it('estrada sozinha é a variante 0', () => {
    expect(tileVariant(map3(['...', '.r.', '...']), 3, 1, 1)).toBe(0);
  });

  it('reta no sentido x liga os lados 2 e 8', () => {
    expect(tileVariant(map3(['...', 'rrr', '...']), 3, 1, 1)).toBe(2 | 8);
  });

  it('reta no sentido y liga os lados 1 e 4', () => {
    expect(tileVariant(map3(['.r.', '.r.', '.r.']), 3, 1, 1)).toBe(1 | 4);
  });

  it('curva liga dois lados vizinhos', () => {
    expect(tileVariant(map3(['.r.', '.rr', '...']), 3, 1, 1)).toBe(1 | 2);
  });

  it('cruzamento em T tem 3 ligações e cruzamento completo tem 4', () => {
    expect(roadConnections(tileVariant(map3(['...', 'rrr', '.r.']), 3, 1, 1))).toBe(3);
    expect(tileVariant(map3(['.r.', 'rrr', '.r.']), 3, 1, 1)).toBe(15);
  });

  it('diagonal não conta como vizinho, e casa ao lado não liga a estrada', () => {
    expect(tileVariant(map3(['r.r', 'hrh', 'r.r']), 3, 1, 1)).toBe(0);
  });

  it('na borda do mapa, o lado de fora não liga a nada', () => {
    expect(tileVariant(map3(['rr.', 'r..', '...']), 3, 0, 0)).toBe(2 | 4);
  });

  it('construção que não é estrada ignora os vizinhos e só olha se há gente', () => {
    const house = map3(['.r.', 'rhr', '.r.']);
    expect(tileVariant(house, 3, 1, 1)).toBe(EMPTY);
    expect(tileVariant(house, 3, 1, 1, true)).toBe(OCCUPIED);
  });

  it('estrada não muda de formato por estar "ocupada"', () => {
    expect(tileVariant(map3(['...', 'rrr', '...']), 3, 1, 1, true)).toBe(2 | 8);
  });
});

describe('variantNeighbors', () => {
  it('lista os 4 vizinhos de lado, sem diagonais', () => {
    expect(variantNeighbors(5, 5)).toEqual([
      { x: 5, y: 4 },
      { x: 6, y: 5 },
      { x: 5, y: 6 },
      { x: 4, y: 5 },
    ]);
  });
});
