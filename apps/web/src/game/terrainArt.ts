// Arte do terreno: cores do chão, água (rios e lagos) e qual árvore cada tile
// mostra. Tudo parado de propósito: há árvore em quase toda tela, e o público
// joga em computador fraco. As imagens das árvores vêm da folha de sprites.

import type { Graphics } from 'pixi.js';
import { MAP_SIZE, terrainAt } from '@sim-sitio/shared';
import { TILE_H, diamond, tileToScreen } from './iso';
import { TREE_VARIANTS } from './spriteAtlas';

const WATER = 0x3f86b8;
const WATER_RIPPLE = 0x7db6d8;
const SAND = 0xd2bd84;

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

/**
 * Escolhe a árvore do tile. Depende só da posição, então é igual para todos. A
 * conta embaralha os bits (um "hash"): uma soma simples repetiria o mesmo tipo em
 * fila, e a mata pareceria plantação.
 */
export function treeVariant(x: number, y: number): number {
  let hash = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) % TREE_VARIANTS;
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
