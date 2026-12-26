// Arte do terreno: água (rios e lagos) e árvores. A água é parada. As árvores
// balançam com um vento leve, num ritmo lento de propósito: há árvore em quase
// toda tela, e o público joga em computador fraco.

import type { Graphics } from 'pixi.js';
import { terrainAt } from '@sim-sitio/shared';
import { TILE_H, diamond, tileToScreen } from './iso';

const WATER = 0x3f86b8;
const WATER_RIPPLE = 0x7db6d8;
const SAND = 0xd2bd84;
const OUTLINE = { width: 1, color: 0x1a1a1a, alpha: 0.6 };

/** Quantos desenhos de árvore existem. Poucos: cada um é uma textura. */
export const TREE_VARIANTS = 3;

/**
 * Quanto o topo da copa anda, em pixels, em cada quadro. Vai a favor do vento
 * e volta, 1 pixel por vez: mais que isso parece vendaval.
 */
const TREE_SWAY = [0, 1, 2, 1];
export const TREE_FRAMES = TREE_SWAY.length;
/** Quadros por segundo das árvores, em qualquer máquina. */
const TREE_FPS = 2;

/**
 * Quantos passos do relógio do mapa cada quadro da árvore dura. Com o relógio
 * a 8 por segundo são 4 passos; na máquina fraca, a 4, são 2.
 */
export function treeTicksPerFrame(animationFps: number): number {
  return Math.max(1, Math.round(animationFps / TREE_FPS));
}

/** Escolhe a árvore do tile. Depende só da posição, então é igual para todos. */
export function treeVariant(x: number, y: number): number {
  return (x * 7 + y * 13) % TREE_VARIANTS;
}

/**
 * Os 4 lados do losango: o vizinho daquele lado e os dois vértices da aresta,
 * na ordem de `diamond` (0 cima, 1 direita, 2 baixo, 3 esquerda).
 */
const SIDES = [
  { dx: 0, dy: -1, from: 0, to: 1 },
  { dx: 1, dy: 0, from: 1, to: 2 },
  { dx: 0, dy: 1, from: 2, to: 3 },
  { dx: -1, dy: 0, from: 3, to: 0 },
] as const;

/** Para quais lados (0 a 3) o tile de água encosta em terra. A borda do mapa não conta. */
export function shoreSides(x: number, y: number, size: number): number[] {
  return [0, 1, 2, 3].filter((side) => {
    const { dx, dy } = SIDES[side]!;
    const nx = x + dx;
    const ny = y + dy;
    const inside = nx >= 0 && ny >= 0 && nx < size && ny < size;
    return inside && terrainAt(nx, ny) !== 'water';
  });
}

/**
 * Desenha a água do tile (x, y) no Graphics do bloco de chão: não cria nenhum
 * objeto novo na tela. Uma faixa de areia marca a margem onde há terra ao lado.
 */
export function drawWater(g: Graphics, x: number, y: number, size: number): void {
  const top = tileToScreen(x, y);
  const cy = top.y + TILE_H / 2;
  const outer = diamond(top.x, cy);
  const inner = diamond(top.x, cy, 0.76);
  g.poly(outer).fill(WATER);

  // Uma marola a cada 3 tiles basta para a água não parecer um piso azul.
  if ((x + 2 * y) % 3 === 0) g.rect(top.x - 7, cy - 1, 10, 1).rect(top.x - 1, cy + 3, 8, 1).fill(WATER_RIPPLE);

  for (const side of shoreSides(x, y, size)) {
    const { from, to } = SIDES[side]!;
    const corner = (points: number[], i: number) => [points[i * 2]!, points[i * 2 + 1]!];
    g.poly([...corner(outer, from), ...corner(outer, to), ...corner(inner, to), ...corner(inner, from)]).fill(SAND);
  }
}

/**
 * Desenha o quadro `frame` de uma árvore, com o centro do losango do tile em
 * (0, 0). Sombra e tronco não se mexem: só a copa, e cada tipo do seu jeito.
 */
export function drawTree(g: Graphics, frame: number, variant: number): void {
  const swayAt = (f: number) => TREE_SWAY[f % TREE_FRAMES] ?? 0;
  const sway = swayAt(frame);

  g.ellipse(0, 2, 11, 5).fill({ color: 0x000000, alpha: 0.18 });
  g.rect(-2, -8, 4, 10).fill(0x5b3a1e);
  if (variant === 0) {
    // Copa redonda: balança inteira, e o brilho atrasa um quadro, como folhas
    // que reviram depois que o vento passa.
    g.circle(sway, -17, 11).fill(0x2f6b2c).stroke(OUTLINE);
    g.circle(-3 + swayAt(frame + TREE_FRAMES - 1), -20, 5).fill(0x458a3c);
  } else if (variant === 1) {
    // Pinheiro: a base é firme e a ponta verga. Cada andar anda mais que o de
    // baixo, e o topo de um é o pé do outro, então a árvore não "quebra".
    for (const [base, half, bottom, top] of [[-5, 12, 0, 0.5], [-14, 9, 0.5, 1], [-22, 6, 1, 1]] as const) {
      const foot = sway * bottom;
      g.poly([foot - half, base, foot + half, base, sway * top, base - 14]).fill(0x24593a).stroke(OUTLINE);
    }
  } else {
    // Duas copas: a da frente segue a de trás um quadro depois.
    g.circle(5 + swayAt(frame + TREE_FRAMES - 1), -13, 8).fill(0x2b6328).stroke(OUTLINE);
    g.circle(-4 + sway, -16, 9).fill(0x3b7a33).stroke(OUTLINE);
  }
}
