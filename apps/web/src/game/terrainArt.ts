// Arte do terreno: cores do chão, água (rios e lagos) e qual árvore cada tile
// mostra. Tudo parado de propósito: há árvore em quase toda tela, e o público
// joga em computador fraco. As imagens das árvores vêm da folha de sprites.

import type { Graphics } from 'pixi.js';
import { MAP_SIZE, isInsideMap, terrainAt, type TreeKind } from '@sim-sitio/shared';
import { TILE_H, diamond, tileToScreen } from './iso';

const WATER = 0x3f86b8;
const WATER_RIPPLE = 0x7db6d8;
const SAND = 0xd2bd84;

/** A posição de um tile. */
interface Point {
  x: number;
  y: number;
}

/** As cores de um tipo de chão: dois tons alternados, como um tabuleiro, e a linha entre os tiles. */
interface GroundColors {
  tones: readonly [number, number];
  edge: number;
}

/** O verde clareia conforme a água fica longe: grama viçosa na beira, mais seca no resto. */
const DARK_GREEN: GroundColors = { tones: [0x418534, 0x3d7e31], edge: 0x2f6826 };
const GREEN: GroundColors = { tones: [0x4f9a3f, 0x4a923b], edge: 0x3a7a2e };
const LIGHT_GREEN: GroundColors = { tones: [0x62ae4e, 0x5da649], edge: 0x4a8c3a };
/** A areia da praia, em volta do mar. */
const BEACH: GroundColors = { tones: [SAND, 0xcab47a], edge: 0xb09a62 };
/** Em volta da praia, a terra escurece aos poucos: um tom no lugar do verde-escuro e outro no do verde médio. */
const DARK_SAND: GroundColors = { tones: [0xbca36b, 0xb49b63], edge: 0x9a8350 };
const BROWN: GroundColors = { tones: [0xa58b57, 0x9d8350], edge: 0x846d3f };
/** Quantos tiles de areia clara há em volta do mar. */
const BEACH_REACH = 1;
/** Até quantos tiles da água (ou da praia) vai cada faixa. */
const DARK_GREEN_REACH = 5;
const GREEN_REACH = 13;

/** O tom de verde a `distance` tiles da água. */
export function greenAt(distance: number): GroundColors {
  if (distance <= DARK_GREEN_REACH) return DARK_GREEN;
  return distance <= GREEN_REACH ? GREEN : LIGHT_GREEN;
}

/**
 * A praia: a terra a até BEACH_REACH passos do mar. O mar é a água ligada à
 * quina de cima; rio e lagos não têm praia. Sai do mapa, e não de uma lista à
 * mão: se o mar mudar, a areia acompanha.
 */
function findBeach(): Set<string> {
  const reached = new Set<string>();
  const beach = new Set<string>();
  /** Os tiles do mapa vizinhos de `from` que ainda não foram visitados. */
  const spread = (from: Point[]) =>
    from
      .flatMap(({ x, y }) => SIDES.map(({ dx, dy }) => ({ x: x + dx, y: y + dy })))
      .filter(({ x, y }) => {
        const key = `${x},${y}`;
        if (!isInsideMap(MAP_SIZE, x, y) || reached.has(key)) return false;
        reached.add(key);
        return true;
      });

  // Primeiro o mar inteiro; a terra em que ele esbarra é o 1º passo da praia.
  let shore: Point[] = [];
  for (let wave = terrainAt(0, 0) === 'water' ? [{ x: 0, y: 0 }] : []; wave.length > 0; ) {
    const next = spread(wave);
    shore.push(...next.filter(({ x, y }) => terrainAt(x, y) !== 'water'));
    wave = next.filter(({ x, y }) => terrainAt(x, y) === 'water');
  }
  for (let step = 1; step <= BEACH_REACH; step++) {
    for (const { x, y } of shore) beach.add(`${x},${y}`);
    shore = spread(shore).filter(({ x, y }) => terrainAt(x, y) !== 'water');
  }
  return beach;
}

let beachTiles: Set<string> | null = null;

/** O tile (x, y) é areia da praia? É só visual: constrói-se nela como na grama. */
export function isBeach(x: number, y: number): boolean {
  beachTiles ??= findBeach();
  return beachTiles.has(`${x},${y}`);
}

/** Os tiles da praia em lista, para medir distância. */
let beachList: Point[] | null = null;

/** As cores do chão do tile (x, y): areia na praia, marrons em volta dela e verde no resto. */
export function groundColors(x: number, y: number): GroundColors {
  if (isBeach(x, y)) return BEACH;
  beachList ??= tilesWhere(isBeach);
  const toBeach = distanceTo(beachList, x, y);
  const toWater = distanceToWater(x, y);
  // Mais perto do rio ou de um lago do que da praia: ali manda o verde deles.
  if (toBeach > toWater || toBeach > GREEN_REACH) return greenAt(toWater);
  return toBeach <= DARK_GREEN_REACH ? DARK_SAND : BROWN;
}

/** Todos os tiles do mapa que passam no teste. */
function tilesWhere(test: (x: number, y: number) => boolean): Point[] {
  const found: Point[] = [];
  for (let y = 0; y < MAP_SIZE; y++) {
    for (let x = 0; x < MAP_SIZE; x++) if (test(x, y)) found.push({ x, y });
  }
  return found;
}

/** Distância em linha reta, em tiles, de (x, y) até o mais próximo de `tiles`. */
function distanceTo(tiles: readonly Point[], x: number, y: number): number {
  let nearest = Infinity;
  // Compara os quadrados e tira a raiz só no fim: mesma resposta, conta mais barata.
  for (const tile of tiles) nearest = Math.min(nearest, (tile.x - x) ** 2 + (tile.y - y) ** 2);
  return Math.sqrt(nearest);
}

let waterTiles: Point[] | null = null;

/**
 * Distância, em tiles, do tile (x, y) até a água mais próxima, com a
 * praia contando como água: o verde começa onde a areia acaba. Em linha reta, e
 * não contando passos: assim as faixas de cor acompanham a curva da margem.
 * Só é chamada ao montar o chão, uma vez por entrada na cidade.
 */
export function distanceToWater(x: number, y: number): number {
  waterTiles ??= tilesWhere((wx, wy) => terrainAt(wx, wy) === 'water' || isBeach(wx, wy));
  return distanceTo(waterTiles, x, y);
}

/** Os desenhos da folha de cada espécie de árvore (a ordem é a de art/treeModel.ts). */
const VARIANTS: Record<TreeKind, readonly number[]> = { pine: [1, 3], palm: [5, 6], other: [0, 2, 4] };

/**
 * Escolhe o desenho da árvore do tile, entre os da espécie dela. Depende só do
 * mapa e da posição, então é igual para todos. A conta embaralha os bits (um
 * "hash"): uma soma simples repetiria o mesmo desenho em fila, e a mata
 * pareceria plantação.
 */
export function treeVariant(x: number, y: number, kind: TreeKind): number {
  let hash = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  hash = (hash ^ (hash >>> 16)) >>> 0;
  const options = VARIANTS[kind];
  return options[(hash >>> 8) % options.length]!;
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
