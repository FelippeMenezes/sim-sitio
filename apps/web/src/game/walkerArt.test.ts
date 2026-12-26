// Testes da arte do morador: nada sai cortado, e a folha de recortes não se embaralha.

import { Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { JOB_TYPES } from '@sim-sitio/shared';
import { LOOKS, WALKER_CELLS, WALKER_FRAME, cellIndex, drawWalker, lookOf } from './walkerArt';

describe('folha do morador', () => {
  it('cada recorte está na posição que cellIndex diz', () => {
    expect(WALKER_CELLS).toHaveLength(32);
    WALKER_CELLS.forEach((cell, i) => expect(cellIndex(cell)).toBe(i));
  });

  it.each(JOB_TYPES)('%s: cabe no recorte com 1 pixel de folga', (job) => {
    LOOKS.forEach((_, look) => {
      for (const cell of WALKER_CELLS) {
        const g = new Graphics();
        drawWalker(g, cell, look, job);
        const { minX, minY, maxX, maxY } = g.bounds;
        expect(minX).toBeGreaterThanOrEqual(WALKER_FRAME.x + 1);
        expect(minY).toBeGreaterThanOrEqual(WALKER_FRAME.y + 1);
        expect(maxX).toBeLessThanOrEqual(WALKER_FRAME.x + WALKER_FRAME.width - 1);
        expect(maxY).toBeLessThanOrEqual(WALKER_FRAME.y + WALKER_FRAME.height - 1);
      }
    });
  });
});

describe('lookOf', () => {
  it('é sempre a mesma, e os vestidos acompanham os nomes femininos do painel', () => {
    expect(lookOf(7)).toBe(lookOf(1));
    // Os nomes alternam: Alcides (1), Benedita (2), Caetano (3), Dalva (4)...
    for (let id = 1; id <= 60; id++) expect(Boolean(LOOKS[lookOf(id)]!.dress)).toBe(id % 2 === 0);
  });
});
