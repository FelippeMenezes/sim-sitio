// Testes da esteira da serraria: a madeira anda, é serrada no meio e o ciclo
// emenda sem pulo.

import { describe, expect, it } from 'vitest';
import { MILL_FRAMES, woodOnBench } from './lumberMillModel.ts';

const frames = Array.from({ length: MILL_FRAMES }, (_, frame) => woodOnBench(frame));

describe('woodOnBench', () => {
  it('antes da serra é tora, depois é tábua, e nada sai da bancada', () => {
    for (const { from, to, sawn } of frames.flat()) {
      expect(from).toBeLessThan(to);
      expect(from).toBeGreaterThanOrEqual(sawn ? 0 : -0.45);
      expect(to).toBeLessThanOrEqual(sawn ? 0.45 : 0);
    }
  });

  it('há tora entrando e tábua saindo ao longo do ciclo', () => {
    expect(frames.flat().some((piece) => piece.sawn)).toBe(true);
    expect(frames.flat().some((piece) => !piece.sawn)).toBe(true);
  });

  it('nenhuma ponta de madeira salta entre quadros, inclusive ao recomeçar', () => {
    const step = 0.5 / MILL_FRAMES + 1e-9;
    const covered = (frame: number, u: number) => woodOnBench(frame).some((p) => u >= p.from && u <= p.to);
    for (let frame = 0; frame < MILL_FRAMES; frame++) {
      // Toda madeira do quadro seguinte já estava um passo atrás neste quadro.
      for (const { from, to } of woodOnBench((frame + 1) % MILL_FRAMES)) {
        const middle = (from + to) / 2;
        if (middle - step > -0.45) expect(covered(frame, middle - step)).toBe(true);
      }
    }
  });
});
