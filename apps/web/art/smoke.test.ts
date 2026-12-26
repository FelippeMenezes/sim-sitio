// Testes da fumaça da chaminé: sobe, some e o ciclo emenda sem pulo.

import { describe, expect, it } from 'vitest';
import { SMOKE_FRAMES, smokePuffs } from './smoke.ts';

describe('smokePuffs', () => {
  it('quanto mais alto o rolo, maior, mais transparente e mais à direita', () => {
    for (let frame = 0; frame < SMOKE_FRAMES; frame++) {
      const puffs = smokePuffs(frame);
      for (let i = 1; i < puffs.length; i++) {
        const [low, high] = [puffs[i - 1]!, puffs[i]!];
        expect(high.y).toBeLessThan(low.y);
        expect(high.radius).toBeGreaterThan(low.radius);
        expect(high.alpha).toBeLessThan(low.alpha);
        expect(high.x).toBeGreaterThan(low.x);
      }
    }
  });

  it('do último quadro para o primeiro, cada rolo continua de onde o de baixo parou', () => {
    const step = smokePuffs(0)[0]!.y - smokePuffs(1)[0]!.y;
    const last = smokePuffs(SMOKE_FRAMES - 1);
    const first = smokePuffs(0);
    for (let i = 1; i < first.length; i++) expect(last[i - 1]!.y - first[i]!.y).toBeCloseTo(step);
    // O rolo do topo some quase invisível, sem piscar.
    expect(last.at(-1)!.alpha).toBeLessThan(0.05);
  });
});
