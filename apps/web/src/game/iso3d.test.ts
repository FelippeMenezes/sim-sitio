// Testes das peças de volume: tons de luz, projeção com altura e a garantia de
// que nenhuma construção é cortada pelo tamanho fixo da textura.

import { describe, expect, it } from 'vitest';
import type { Graphics } from 'pixi.js';
import { BUILDING_TYPES } from '@sim-sitio/shared';
import { ART_FRAME, BUILDING_ART, EMPTY, OCCUPIED } from './buildingArt';
import { iso, shade } from './iso3d';

describe('shade', () => {
  it('escurece e clareia cada canal sem passar de 255', () => {
    expect(shade(0x804020, 0.5)).toBe(0x402010);
    expect(shade(0x804020, 1)).toBe(0x804020);
    expect(shade(0xff8000, 2)).toBe(0xffff00);
  });
});

describe('iso', () => {
  it('a altura sobe na tela sem mexer para os lados', () => {
    expect(iso(0, 0)).toEqual([0, 0]);
    expect(iso(0.5, 0.5, 10)).toEqual([0, 6]);
  });
});

describe('tamanho da arte', () => {
  it.each(BUILDING_TYPES)('%s cabe na textura em todos os quadros', (type) => {
    const points: [number, number][] = [];
    // Um Graphics de mentira que só anota onde cada forma encosta.
    const g: unknown = new Proxy(
      {},
      {
        get: (_, name) => (...args: unknown[]) => {
          const n = args.flat().filter((arg) => typeof arg === 'number');
          const [x = 0, y = 0, a = 0, b = a] = n;
          if (name === 'poly') for (let i = 0; i < n.length; i += 2) points.push([n[i]!, n[i + 1]!]);
          else if (name === 'rect') points.push([x, y], [x + a, y + b]);
          else if (name === 'circle' || name === 'ellipse') points.push([x - a, y - b], [x + a, y + b]);
          else if (name === 'moveTo' || name === 'lineTo') points.push([x, y]);
          return g;
        },
      },
    );
    const art = BUILDING_ART[type];
    for (const variant of type === 'road' ? [0, 5, 15] : [EMPTY, OCCUPIED]) {
      for (let frame = 0; frame < art.frames(variant); frame++) art.draw(g as Graphics, frame, variant);
    }
    expect(points.length).toBeGreaterThan(0);
    for (const [x, y] of points) {
      expect(x).toBeGreaterThanOrEqual(ART_FRAME.x);
      expect(x).toBeLessThanOrEqual(ART_FRAME.x + ART_FRAME.width);
      expect(y).toBeGreaterThanOrEqual(ART_FRAME.y);
      expect(y).toBeLessThanOrEqual(ART_FRAME.y + ART_FRAME.height);
    }
  });
});
