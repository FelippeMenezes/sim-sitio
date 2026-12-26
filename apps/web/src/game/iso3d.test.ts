// Testes das peças de volume: tons de luz e projeção com altura.

import { describe, expect, it } from 'vitest';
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
