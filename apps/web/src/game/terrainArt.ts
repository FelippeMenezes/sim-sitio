// Arte do terreno: cores do chão, água (rios e lagos) e árvores. A água é parada. As árvores
// balançam com um vento leve, num ritmo lento de propósito: há árvore em quase
// toda tela, e o público joga em computador fraco.

import type { Graphics } from 'pixi.js';
import { MAP_SIZE, terrainAt } from '@sim-sitio/shared';
import { TILE_H, diamond, tileToScreen } from './iso';
import { SHADOW, shade } from './iso3d';

const WATER = 0x3f86b8;
const WATER_RIPPLE = 0x7db6d8;
const SAND = 0xd2bd84;
const TRUNK = 0x6b4526;
const PINE = 0x2a6040;

/** As cores de um tipo de chão: dois tons alternados, como um tabuleiro, e a linha entre os tiles. */
interface GroundColors {
  tones: readonly [number, number];
  edge: number;
}

/** O verde clareia conforme a água fica longe: grama viçosa na beira, mais seca no resto. */
const DARK_GREEN: GroundColors = { tones: [0x418534, 0x3d7e31], edge: 0x2f6826 };
const GREEN: GroundColors = { tones: [0x4f9a3f, 0x4a923b], edge: 0x3a7a2e };
const LIGHT_GREEN: GroundColors = { tones: [0x62ae4e, 0x5da649], edge: 0x4a8c3a };
/** Até quantos tiles da água vai cada faixa. */
const DARK_GREEN_REACH = 5;
const GREEN_REACH = 10;

/** As cores do chão a `distance` tiles da água. */
export function groundColors(distance: number): GroundColors {
  if (distance <= DARK_GREEN_REACH) return DARK_GREEN;
  return distance <= GREEN_REACH ? GREEN : LIGHT_GREEN;
}

let waterTiles: { x: number; y: number }[] | null = null;

/**
 * Distância, em tiles, do tile (x, y) até a água mais próxima. Em linha reta, e
 * não contando passos: assim as faixas de cor acompanham a curva da margem.
 * Só é chamada ao montar o chão, uma vez por entrada na cidade.
 */
export function distanceToWater(x: number, y: number): number {
  if (!waterTiles) {
    waterTiles = [];
    for (let wy = 0; wy < MAP_SIZE; wy++) {
      for (let wx = 0; wx < MAP_SIZE; wx++) if (terrainAt(wx, wy) === 'water') waterTiles.push({ x: wx, y: wy });
    }
  }
  let nearest = Infinity;
  // Compara os quadrados e tira a raiz só no fim: mesma resposta, conta mais barata.
  for (const water of waterTiles) nearest = Math.min(nearest, (water.x - x) ** 2 + (water.y - y) ** 2);
  return Math.sqrt(nearest);
}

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

  g.ellipse(6, 1, 13, 5).fill(SHADOW);
  g.rect(-2, -9, 2, 11).fill(TRUNK).rect(0, -9, 2, 11).fill(shade(TRUNK, 0.65));
  if (variant === 0) {
    // Carvalho: balança inteiro, e a parte clara atrasa um quadro, como folhas
    // que reviram depois que o vento passa.
    drawCrown(g, sway, -18, 11, 0x2f6b2c, swayAt(frame + TREE_FRAMES - 1) - sway);
  } else if (variant === 1) {
    // Pinheiro: a base é firme e a ponta verga. Cada andar anda mais que o de
    // baixo, e o topo de um é o pé do outro, então a árvore não "quebra".
    for (const [base, half, bottom, top] of [[-5, 12, 0, 0.5], [-14, 9, 0.5, 1], [-22, 6, 1, 1]] as const) {
      const foot = sway * bottom;
      const tip = sway * top;
      // Metade no sol, metade na sombra: é o que transforma o triângulo em cone.
      g.poly([foot - half, base, foot + 1, base + 2, tip, base - 14]).fill(PINE);
      g.poly([foot + 1, base + 2, foot + half, base, tip, base - 14]).fill(shade(PINE, 0.62));
      g.poly([foot - half, base, foot - half * 0.45, base + 1, tip, base - 14]).fill(shade(PINE, 1.35));
    }
  } else {
    // Duas copas: a da frente segue a de trás um quadro depois.
    drawCrown(g, 5 + swayAt(frame + TREE_FRAMES - 1), -13, 8, 0x2b6328, 0);
    drawCrown(g, -4 + sway, -17, 9, 0x3b7a33, 0);
  }
}

/**
 * Copa redonda com volume: escura embaixo à direita, clara em cima à esquerda
 * e pontinhos de folha. `lag` desloca só a parte clara.
 */
function drawCrown(g: Graphics, x: number, y: number, radius: number, color: number, lag: number): void {
  g.circle(x, y, radius).fill(shade(color, 0.62));
  g.circle(x - radius * 0.1, y - radius * 0.12, radius * 0.86).fill(shade(color, 0.85));
  g.circle(x - radius * 0.22 + lag, y - radius * 0.24, radius * 0.66).fill(shade(color, 1.1));
  g.circle(x - radius * 0.34 + lag, y - radius * 0.4, radius * 0.36).fill(shade(color, 1.45));
  for (const [u, v] of [[0.35, -0.35], [0.5, 0.15], [-0.1, 0.45]] as const) g.rect(x + u * radius, y + v * radius, 2, 1);
  g.fill(shade(color, 1.2));
  for (const [u, v] of [[-0.55, 0.1], [0.05, -0.1], [-0.2, -0.65]] as const) g.rect(x + u * radius, y + v * radius, 2, 1);
  g.fill(shade(color, 0.75));
}
