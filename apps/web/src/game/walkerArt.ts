// Arte do morador: uma pessoa de uns 9 pixels, com luz da esquerda e sombra.
// São poucas texturas (cor da roupa × frente/costas × 2 passos), usadas por
// todos os moradores do mapa.

import type { Graphics } from 'pixi.js';
import { SHADOW, shade } from './iso3d';

/** Área da textura, com os pés em (0, 0). Pequena: a pessoa ocupa pouca memória. */
export const WALKER_FRAME = { x: -4, y: -11, width: 10, height: 13 } as const;
/** Passos da caminhada. */
export const WALKER_STEPS = 2;
/** Cores de roupa: dá para seguir alguém com os olhos, como no RollerCoaster Tycoon. */
export const SHIRTS = [0x4f6fa0, 0xb5452f, 0x5f8a3c, 0xc9a13b, 0x7d5a94, 0xd8d2c2] as const;

const SKIN = 0xe0b48a;
const HAIR = 0x5a3a20;
const PANTS = 0x4a3a2c;

/** Desenha um morador no passo `step`. De costas (`away`), só se vê o cabelo. */
export function drawWalker(g: Graphics, step: number, shirt: number, away: boolean): void {
  g.ellipse(2, 0, 3, 1.2).fill(SHADOW);
  // Pernas: juntas num passo, abertas no outro.
  const stride = step % WALKER_STEPS;
  g.rect(-1 - stride, -3, 1, 3 - stride).rect(1, -3, 1, 3).fill(PANTS);
  g.rect(-2, -7, 2, 4).fill(shirt);
  g.rect(0, -7, 2, 4).fill(shade(shirt, 0.68));
  g.rect(-1, -9, 3, 2).fill(away ? HAIR : SKIN);
  g.rect(-1, -10, 3, 1).fill(HAIR);
}
