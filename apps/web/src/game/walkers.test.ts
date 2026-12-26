// Testes dos moradores na rua: rota só por estrada, ida, trabalho, volta e casa.

import { describe, expect, it } from 'vitest';
import type { Tile } from '@sim-sitio/shared';
import { insideUntil, roadsTo, routeFrom, spread, stepAt, walkerAt, type Point } from './walkers';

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

describe('insideUntil (levado pela mão até o trabalho)', () => {
  it('fica lá dentro até o fim do turno atual ou, no descanso, do próximo', () => {
    expect(insideUntil(-30)).toBe(600); // turno ainda vai começar
    expect(insideUntil(0)).toBe(600);
    expect(insideUntil(599)).toBe(600);
    expect(insideUntil(650)).toBe(720 + 600);
    expect(insideUntil(720 + 10)).toBe(720 + 600);
  });
});

describe('walkerAt', () => {
  const path = route(['hrrrf', '.....', '.....', '.....', '.....'], { x: 0, y: 0 }, { x: 4, y: 0 })!;
  // 3 tiles a 0,4 por segundo = 7,5 s. O turno tem 600 s e o descanso, 120 s.
  const walk = 7.5;

  it('sai de casa, chega ao trabalho, some, volta aos 10 minutos e fica em casa', () => {
    expect(walkerAt(path, -1)).toBeNull();
    expect(walkerAt(path, 0)!.x).toBeCloseTo(0.5 + 0.08);
    expect(walkerAt(path, walk / 2)!.x).toBeCloseTo(2 + 0.08);
    expect(walkerAt(path, walk + 1)).toBeNull();
    expect(walkerAt(path, 599)).toBeNull();
    expect(walkerAt(path, 600 + walk / 2)!.x).toBeCloseTo(2 - 0.08);
    expect(walkerAt(path, 700)).toBeNull();
    expect(walkerAt(path, 720 + walk / 2)!.x).toBeCloseTo(2 + 0.08);
  });

  it('anda em ritmo constante, sem pular', () => {
    for (let t = 0; t + 0.25 < walk; t += 0.25) {
      expect(walkerAt(path, t + 0.25)!.x - walkerAt(path, t)!.x).toBeCloseTo(0.1);
    }
  });

  it('olha para onde anda, nas 4 direções', () => {
    expect(walkerAt(path, 1)).toMatchObject({ direction: 0, returning: false });
    expect(walkerAt(path, 601)).toMatchObject({ direction: 2, returning: true });
    const down = route(['h..', 'r..', 'f..'], { x: 0, y: 0 }, { x: 0, y: 2 })!;
    expect(walkerAt(down, 1)!.direction).toBe(1);
    expect(walkerAt(down, 601)!.direction).toBe(3);
  });

  it('vira na curva', () => {
    const corner = route(['hr.', '.r.', '.f.'], { x: 0, y: 0 }, { x: 1, y: 2 })!;
    expect(walkerAt(corner, 0.5)!.direction).toBe(0);
    expect(walkerAt(corner, 2)!.direction).toBe(1);
  });

  it('conta os tiles andados desde a porta, na ida e na volta', () => {
    expect(walkerAt(path, 5)!.walked).toBeCloseTo(2);
    expect(walkerAt(path, 605)!.walked).toBeCloseTo(2);
  });

  it('quem tem pressa chega antes', () => {
    expect(walkerAt(path, 7, 1.1)).toBeNull();
    expect(walkerAt(path, 7)).not.toBeNull();
  });

  it('funciona com uma estrada só entre a casa e o trabalho', () => {
    const short = route(['hrf', '...', '...'], { x: 0, y: 0 }, { x: 2, y: 0 })!;
    for (let t = 0; t < 2.5; t += 0.2) expect(walkerAt(short, t)!.x).toBeCloseTo(0.5 + t * 0.4 + 0.08);
  });

  it('quem mora longe aperta o passo e está em casa antes do próximo turno', () => {
    const far = Array.from({ length: 202 }, (_, x) => ({ x, y: 0 }));
    expect(walkerAt(far, 600 + 100)).not.toBeNull();
    expect(walkerAt(far, 600 + 119)).toBeNull();
  });
});

describe('stepAt', () => {
  it('percorre os 4 quadros a cada passada e recomeça', () => {
    expect([0, 0.07, 0.13, 0.19, 0.25].map((walked) => stepAt(walked, false))).toEqual([0, 1, 2, 3, 0]);
  });

  it('na máquina fraca alterna só entre as duas pernas', () => {
    expect([0, 0.07, 0.13, 0.19, 0.25].map((walked) => stepAt(walked, true))).toEqual([0, 0, 2, 2, 0]);
  });
});

describe('spread', () => {
  it('devolve todos se couberem, ou uma amostra da lista inteira', () => {
    expect(spread([1, 2, 3], 5)).toEqual([1, 2, 3]);
    expect(spread([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 5)).toEqual([0, 2, 4, 6, 8]);
    expect(spread([1, 2, 3], 0)).toEqual([]);
  });
});
