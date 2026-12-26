// Testes dos moradores: rota só por estrada, ida, trabalho, volta e casa.

import { describe, expect, it } from 'vitest';
import type { Tile } from '@sim-sitio/shared';
import { previewResidents, roadsTo, routeFrom, spread, walkerAt, type Point } from './walkers';

const LETTERS: Record<string, Tile> = { r: 'road', h: 'house', f: 'farm', m: 'lumberMill' };

/** Monta um mapa quadrado a partir de um desenho em texto (h casa, r estrada, f fazenda, m serraria). */
const map = (rows: string[]): Tile[] => rows.join('').split('').map((c) => LETTERS[c] ?? null);

/** Atalho: a rota entre dois pontos do mapa. */
function route(rows: string[], home: Point, work: Point): Point[] | null {
  const tiles = map(rows);
  return routeFrom(roadsTo(tiles, rows.length, work), tiles, rows.length, home, work);
}

describe('rota', () => {
  it('vai da calçada de casa à calçada do trabalho pela estrada', () => {
    expect(route(['hrf', '...', '...'], { x: 0, y: 0 }, { x: 2, y: 0 })).toEqual([
      { x: 0.5, y: 0 },
      { x: 1, y: 0 },
      { x: 1.5, y: 0 },
    ]);
  });

  it('escolhe o caminho mais curto', () => {
    const rows = ['hrrrf', 'r...r', 'r...r', 'rrrrr', '.....'];
    expect(route(rows, { x: 0, y: 0 }, { x: 4, y: 0 })).toHaveLength(5);
  });

  it('sem estrada ligando os dois, não há rota', () => {
    expect(route(['hr.', '...', '.rf'], { x: 0, y: 0 }, { x: 2, y: 2 })).toBeNull();
    expect(route(['h.f', '...', '...'], { x: 0, y: 0 }, { x: 2, y: 0 })).toBeNull();
  });

  it('diagonal não conta como caminho', () => {
    expect(route(['hr.', '..r', '..f'], { x: 0, y: 0 }, { x: 2, y: 2 })).toBeNull();
  });
});

describe('walkerAt', () => {
  const path = route(['hrrrf', '.....', '.....', '.....', '.....'], { x: 0, y: 0 }, { x: 4, y: 0 })!;
  // 3 tiles a 0,8 por segundo = 3,75 s de caminhada; 14 s de trabalho; 8 s em casa.
  const walk = 3.75;
  const cycle = walk * 2 + 14 + 8;

  it('sai de casa, chega ao trabalho, some, volta e fica em casa', () => {
    expect(walkerAt(path, 0, 0)!.x).toBeCloseTo(0.5 + 0.08);
    expect(walkerAt(path, walk / 2, 0)!.x).toBeCloseTo(2 + 0.08);
    expect(walkerAt(path, walk - 0.001, 0)!.x).toBeCloseTo(3.5 + 0.08, 1);
    expect(walkerAt(path, walk + 7, 0)).toBeNull();
    expect(walkerAt(path, walk + 14 + walk / 2, 0)!.x).toBeCloseTo(2 - 0.08);
    expect(walkerAt(path, cycle - 1, 0)).toBeNull();
  });

  it('anda em ritmo constante, sem pular', () => {
    for (let t = 0; t + 0.125 < walk; t += 0.125) {
      const step = walkerAt(path, t + 0.125, 0)!.x - walkerAt(path, t, 0)!.x;
      expect(step).toBeCloseTo(0.1);
    }
  });

  it('mostra as costas só quando sobe na tela', () => {
    expect(walkerAt(path, 1, 0)!.away).toBe(false);
    expect(walkerAt(path, walk + 14 + 1, 0)!.away).toBe(true);
  });

  it('moradores da mesma casa não andam juntos', () => {
    const inStreet = [0, 1, 2, 3, 4].filter((seed) => walkerAt(path, 1, seed));
    expect(inStreet.length).toBeLessThan(5);
  });

  it('funciona com uma estrada só entre a casa e o trabalho', () => {
    const short = route(['hrf', '...', '...'], { x: 0, y: 0 }, { x: 2, y: 0 })!;
    for (let t = 0; t < 1.25; t += 0.1) {
      const { x } = walkerAt(short, t, 0)!;
      expect(x).toBeCloseTo(0.5 + t * 0.8 + 0.08);
    }
  });
});

describe('spread', () => {
  it('devolve todos se couberem, ou uma amostra da lista inteira', () => {
    expect(spread([1, 2, 3], 5)).toEqual([1, 2, 3]);
    expect(spread([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 5)).toEqual([0, 2, 4, 6, 8]);
    expect(spread([1, 2, 3], 0)).toEqual([]);
  });
});

describe('previewResidents', () => {
  it('põe 5 por casa e no máximo 10 por trabalho', () => {
    const residents = previewResidents(map(['hhh', 'rrr', 'f..']), 3);
    expect(residents).toHaveLength(15);
    expect(residents.filter((r) => r.work)).toHaveLength(10);
  });
});
