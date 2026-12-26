// Testes do relógio da cidade: anda sozinho e só se acerta quando precisa.

import { describe, expect, it } from 'vitest';
import { CityClock } from './cityClock';

describe('CityClock', () => {
  it('segue contando entre um aviso e outro do servidor', () => {
    const clock = new CityClock();
    clock.sync(10, 1000);
    expect(clock.seconds(1000)).toBe(20);
    expect(clock.seconds(2500)).toBe(21.5);
  });

  it('ignora atraso pequeno da rede, sem pular', () => {
    const clock = new CityClock();
    clock.sync(10, 0);
    clock.sync(11, 2700); // aviso chegou 0,7 s atrasado
    expect(clock.seconds(2700)).toBeCloseTo(22.7);
  });

  it('acerta quando a diferença é grande (aba dormiu, servidor parou)', () => {
    const clock = new CityClock();
    clock.sync(10, 0);
    clock.sync(11, 60_000);
    expect(clock.seconds(60_000)).toBe(22);
  });
});
