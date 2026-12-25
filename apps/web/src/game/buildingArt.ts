// Arte das construções, quadro a quadro. Cada construção diz quantos quadros
// tem e como desenhar cada um. O IsoRenderer transforma esses desenhos em
// texturas UMA vez, no carregamento, e animar vira só trocar a textura do
// sprite. Por isso o padrão aguenta o mapa inteiro animado em máquina fraca.
//
// Construção parada é só uma animação de 1 quadro: o mesmo caminho serve
// para todas, e dar vida a uma nova é mudar `frames` e o `draw`.
//
// Algumas construções mudam de desenho conforme a vizinhança: a estrada é
// reta, curva, ponta ou cruzamento dependendo de onde há outras estradas.
// Isso é a "variante" do tile (veja tileVariant).

import type { Graphics } from 'pixi.js';
import { BUILDINGS, isInsideMap, tileIndex, type BuildingType, type Tile } from '@sim-sitio/shared';
import { TILE_H, TILE_W, diamond } from './iso';

/**
 * Retângulo comum a todas as texturas, relativo ao CENTRO do losango do tile.
 * Fixo de propósito: se cada quadro tivesse o próprio tamanho, a construção
 * "pularia" na tela ao trocar de quadro. A folga em cima cabe a mais alta
 * (serraria, 18 px).
 */
export const ART_FRAME = {
  x: -TILE_W / 2 - 2,
  y: -TILE_H / 2 - 40,
  width: TILE_W + 4,
  height: TILE_H + 44,
} as const;

/** Como desenhar uma construção: quantos quadros e o desenho de cada um. */
export interface BuildingArt {
  /** Quantos quadros a animação tem nesta variante (1 = parada). */
  frames(variant: number): number;
  /** Desenha o quadro `frame` com o centro do losango do tile em (0, 0). */
  draw(g: Graphics, frame: number, variant: number): void;
}

const OUTLINE = { width: 1, color: 0x1a1a1a, alpha: 0.6 };

/** O bloco isométrico (topo + face esquerda + face direita) de qualquer construção. */
function drawBlock(g: Graphics, type: BuildingType): void {
  const { colors, height: h } = BUILDINGS[type];
  const scale = h === 0 ? 1 : 0.8; // construções altas ficam num "lote" menor
  const [tx, ty, rx, ry, bx, by, lx, ly] = diamond(0, 0, scale) as [
    number, number, number, number, number, number, number, number,
  ];
  if (h > 0) {
    g.poly([lx, ly - h, bx, by - h, bx, by, lx, ly]).fill(colors.left).stroke(OUTLINE);
    g.poly([bx, by - h, rx, ry - h, rx, ry, bx, by]).fill(colors.right).stroke(OUTLINE);
  }
  g.poly([tx, ty - h, rx, ry - h, bx, by - h, lx, ly - h]).fill(colors.top).stroke(OUTLINE);
}

// --- Fazenda ---------------------------------------------------------------

/** Inclinação das pontas do trigo em cada quadro: vai com o vento e volta. */
const WHEAT_SWAY = [0, 1, 2, 1];

/** Fazenda: o bloco amarelo com fileiras de trigo balançando ao vento. */
function drawFarm(g: Graphics, frame: number): void {
  drawBlock(g, 'farm');
  const h = BUILDINGS.farm.height;
  const hw = (TILE_W / 2) * 0.8;
  const hh = (TILE_H / 2) * 0.8;
  const sway = WHEAT_SWAY[frame % WHEAT_SWAY.length] ?? 0;

  // (u, v) vão de 0 a 1 ao longo dos dois lados do losango do topo.
  for (let v = 0.2; v < 0.9; v += 0.2) {
    for (let u = 0.15; u < 0.9; u += 0.14) {
      const x = (u - v) * hw;
      const y = -hh + (u + v) * hh - h;
      g.moveTo(x, y).lineTo(x + sway, y - 5);
    }
  }
  g.stroke({ width: 1.5, color: 0x9a7d22 });
}

// --- Estrada -----------------------------------------------------------------

/**
 * Os 4 lados do tile, cada um um bit da variante da estrada. A ordem segue o
 * relógio na tela, a partir do lado de cima à direita. `dx, dy` é o vizinho
 * daquele lado no mapa; `point` é o meio da aresta do losango, por onde a
 * estrada sai do tile.
 */
const ROAD_SIDES = [
  { dx: 0, dy: -1, point: { x: 16, y: -8 } }, // bit 1: cima-direita
  { dx: 1, dy: 0, point: { x: 16, y: 8 } }, // bit 2: baixo-direita
  { dx: 0, dy: 1, point: { x: -16, y: 8 } }, // bit 4: baixo-esquerda
  { dx: -1, dy: 0, point: { x: -16, y: -8 } }, // bit 8: cima-esquerda
] as const;

/** Quadros do viajante andando na estrada (um passo por quadro). */
const ROAD_FRAMES = 8;
const CENTER = { x: 0, y: 0 };

type Point = { x: number; y: number };

/** Quais lados (0 a 3) estão ligados a outra estrada nesta variante. */
function roadSides(variant: number): number[] {
  return [0, 1, 2, 3].filter((side) => variant & (1 << side));
}

/** Quantos vizinhos de estrada: 3 ou 4 é cruzamento. */
export function roadConnections(variant: number): number {
  return roadSides(variant).length;
}

/** Ponto a `t` (0 a 1) do caminho que vai de `a` até `b` passando pelo centro. */
function pathPoint(a: Point, b: Point, t: number): Point {
  const [from, to, k] = t < 0.5 ? [a, CENTER, t * 2] : [CENTER, b, t * 2 - 1];
  return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
}

/** Um viajante de pixel art (corpo marrom, cabeça clara) com os pés em `p`. */
function drawTraveler(g: Graphics, p: Point): void {
  const x = Math.round(p.x);
  const y = Math.round(p.y);
  g.rect(x - 1, y - 4, 3, 4).fill(0x3b2a1a);
  g.rect(x - 1, y - 6, 2, 2).fill(0xe0b48a);
}

/**
 * Estrada: o calçamento, uma faixa de terra mais clara para cada lado ligado
 * e o movimento, que muda conforme o formato:
 *  - ponta (1 lado): o viajante vai até o meio e volta;
 *  - reta ou curva (2 lados): o viajante atravessa de um lado ao outro;
 *  - cruzamento (3 ou 4 lados): uma pracinha no meio e a passagem "em turnos",
 *    primeiro quem vai no sentido x, depois quem vai no sentido y, como num
 *    cruzamento de vila em que um espera o outro passar;
 *  - sozinha (0 lados): parada.
 */
function drawRoad(g: Graphics, frame: number, variant: number): void {
  drawBlock(g, 'road');
  const sides = roadSides(variant);

  for (const side of sides) {
    const { point } = ROAD_SIDES[side]!;
    g.moveTo(CENTER.x, CENTER.y).lineTo(point.x, point.y);
  }
  if (sides.length > 0) {
    // Ponta reta, não arredondada: a arredondada invadiria o tile vizinho e
    // cobriria o viajante dele. O círculo no meio emenda os braços.
    g.stroke({ width: 8, color: 0xa3967a });
    g.circle(0, 0, 4).fill(0xa3967a);
  }

  const point = (side: number): Point => ROAD_SIDES[side]!.point;
  const t = frame / ROAD_FRAMES;

  if (sides.length >= 3) {
    // Pracinha do cruzamento: um losango de pedra mais clara no meio.
    g.poly(diamond(0, 0, 0.3)).fill(0xc9bb94).stroke(OUTLINE);
    // Metade dos quadros para o eixo x (lados 1 e 3), metade para o eixo y (0 e 2).
    const half = ROAD_FRAMES / 2;
    const [a, b] = frame < half ? [3, 1] : [0, 2];
    const k = (frame % half) / half;
    // Num cruzamento em T, um dos eixos só tem um braço: o viajante vem até o meio.
    const from = sides.includes(a) ? point(a) : CENTER;
    const to = sides.includes(b) ? point(b) : CENTER;
    drawTraveler(g, pathPoint(from, to, k));
  } else if (sides.length === 2) {
    drawTraveler(g, pathPoint(point(sides[0]!), point(sides[1]!), t));
  } else if (sides.length === 1) {
    // Vai e volta: 0 → 1 → 0 ao longo do ciclo.
    const k = t < 0.5 ? t * 2 : 2 - t * 2;
    drawTraveler(g, pathPoint(point(sides[0]!), CENTER, k / 2));
  }
}

// --- Catálogo ----------------------------------------------------------------

/** Construção parada: 1 quadro, só o bloco. */
function staticArt(type: BuildingType): BuildingArt {
  return { frames: () => 1, draw: (g) => drawBlock(g, type) };
}

/** A arte de cada construção. Para animar uma nova, troque o 1 e o desenho. */
export const BUILDING_ART: Record<BuildingType, BuildingArt> = {
  road: { frames: (variant) => (roadConnections(variant) === 0 ? 1 : ROAD_FRAMES), draw: drawRoad },
  house: staticArt('house'),
  farm: { frames: () => WHEAT_SWAY.length, draw: drawFarm },
  lumberMill: staticArt('lumberMill'),
};

/**
 * A variante de um tile, que depende dos vizinhos. Na estrada, é uma soma de
 * bits: 1 se há estrada em cima-direita, 2 em baixo-direita, 4 em
 * baixo-esquerda e 8 em cima-esquerda. Ex.: 1 + 4 = 5 é uma reta, 15 é um
 * cruzamento completo. As outras construções não dependem dos vizinhos (0).
 */
export function tileVariant(tiles: readonly Tile[], size: number, x: number, y: number): number {
  if (tiles[tileIndex(size, x, y)] !== 'road') return 0;
  let variant = 0;
  ROAD_SIDES.forEach(({ dx, dy }, side) => {
    const nx = x + dx;
    const ny = y + dy;
    if (isInsideMap(size, nx, ny) && tiles[tileIndex(size, nx, ny)] === 'road') variant |= 1 << side;
  });
  return variant;
}

/** Os vizinhos de (x, y) que dependem dele para escolher a própria variante. */
export function variantNeighbors(x: number, y: number): Point[] {
  return ROAD_SIDES.map(({ dx, dy }) => ({ x: x + dx, y: y + dy }));
}

/**
 * Qual quadro um tile mostra no tick `tick` do relógio de animação.
 * Somar x + y desencontra os vizinhos: em vez de todas as fazendas
 * balançarem juntas como um robô, uma "onda" de vento atravessa o campo.
 */
export function animationFrame(tick: number, x: number, y: number, frames: number): number {
  return (tick + x + y) % frames;
}
