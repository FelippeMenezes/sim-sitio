// Testes da escolha de quadro das animações e do catálogo de arte.

import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES } from '@sim-sitio/shared';
import { BUILDING_ART, animationFrame } from './buildingArt';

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
    for (const type of BUILDING_TYPES) expect(BUILDING_ART[type].frames).toBeGreaterThanOrEqual(1);
  });

  it('a fazenda é animada', () => {
    expect(BUILDING_ART.farm.frames).toBeGreaterThan(1);
  });
});
