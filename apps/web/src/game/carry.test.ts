// Testes da mira ao levar um morador: qual construção está sob a mão e se ela aceita.

import { describe, expect, it } from 'vitest';
import type { Resident, Tile } from '@sim-sitio/shared';
import { acceptsWorker, workplaceAt } from './carry';
import { TILE_H, tileToScreen } from './iso';

const LETTERS: Record<string, Tile> = { r: 'road', h: 'house', f: 'farm', m: 'lumberMill' };
const map = (rows: string[]): Tile[] => rows.join('').split('').map((c) => LETTERS[c] ?? null);

/** O centro do tile, em pixels do mapa, `up` pixels acima do chão. */
const center = (x: number, y: number, up = 0) => {
  const top = tileToScreen(x, y);
  return { x: top.x, y: top.y + TILE_H / 2 - up };
};

describe('workplaceAt', () => {
  const tiles = map(['...', '.m.', '..h']);

  it('acha a construção pelo chão e também pelo telhado', () => {
    expect(workplaceAt(tiles, 3, center(1, 1))).toEqual({ x: 1, y: 1 });
    expect(workplaceAt(tiles, 3, center(1, 1, 24))).toEqual({ x: 1, y: 1 });
  });

  it('grama, casa e fora do mapa não são local de trabalho', () => {
    expect(workplaceAt(tiles, 3, center(2, 0))).toBeNull();
    expect(workplaceAt(tiles, 3, center(2, 2))).toBeNull();
    expect(workplaceAt(tiles, 3, center(-5, -5))).toBeNull();
  });
});

describe('acceptsWorker', () => {
  /** Um morador da casa (0, 0). */
  const person = (id: number, work: Resident['work'] = null): Resident => ({ id, home: { x: 0, y: 0 }, job: null, work, shiftStart: 0 });
  const mill = { x: 2, y: 0 };

  it('aceita com estrada e vaga, inclusive quem já trabalha lá', () => {
    const tiles = map(['hrm', '...', '...']);
    const crew = [1, 2, 3, 4, 5].map((id) => person(id, mill));
    expect(acceptsWorker(person(9), mill, crew.slice(1), tiles, 3)).toBe(true);
    expect(acceptsWorker(person(9), mill, crew, tiles, 3)).toBe(false);
    expect(acceptsWorker(crew[0]!, mill, crew, tiles, 3)).toBe(true);
  });

  it('recusa sem estrada', () => {
    expect(acceptsWorker(person(1), mill, [], map(['h.m', '...', '...']), 3)).toBe(false);
  });
});
