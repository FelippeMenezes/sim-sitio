// Arte da estrada: calçamento de pedra, meio-fio onde a rua acaba, trilho de
// terra ligando às vizinhas e um viajante. O formato (reta, curva, ponta ou
// cruzamento) é a "variante", uma soma de bits com os lados ligados.

import type { Graphics } from 'pixi.js';
import { BUILDINGS } from '@sim-sitio/shared';
import { diamond } from './iso';
import { SHADOW, iso, poly, shade } from './iso3d';

/**
 * Os 4 lados do tile, cada um um bit da variante da estrada. A ordem segue o
 * relógio na tela, a partir do lado de cima à direita. `dx, dy` é o vizinho
 * daquele lado no mapa; `point` é o meio da aresta do losango, por onde a
 * estrada sai do tile.
 */
export const ROAD_SIDES = [
  { dx: 0, dy: -1, point: { x: 16, y: -8 } }, // bit 1: cima-direita
  { dx: 1, dy: 0, point: { x: 16, y: 8 } }, // bit 2: baixo-direita
  { dx: 0, dy: 1, point: { x: -16, y: 8 } }, // bit 4: baixo-esquerda
  { dx: -1, dy: 0, point: { x: -16, y: -8 } }, // bit 8: cima-esquerda
] as const;

/** Quadros do viajante andando na estrada (um passo por quadro). */
export const ROAD_FRAMES = 8;
const CENTER = { x: 0, y: 0 };

export type Point = { x: number; y: number };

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

const TRACK = 0xa8946c;
const CURB = 0xb0a894;
/** Pedras por lado do tile. */
const STONES = 7;

/** Um viajante com os pés em `p`: sombra, túnica clara do lado do sol, cabeça e chapéu. */
function drawTraveler(g: Graphics, p: Point): void {
  const x = Math.round(p.x);
  const y = Math.round(p.y);
  g.ellipse(x + 2, y, 3, 1.2).fill(SHADOW);
  g.rect(x - 1, y - 5, 2, 5).fill(0x4f6fa0);
  g.rect(x + 1, y - 5, 1, 5).fill(0x34496b);
  g.rect(x - 1, y - 7, 3, 2).fill(0xe0b48a);
  g.rect(x - 1, y - 8, 3, 1).fill(0x5a3a20);
}

/** Calçamento: a argamassa escura por baixo e as pedras por cima, em 3 tons. */
function drawPaving(g: Graphics): void {
  const { top } = BUILDINGS.road.colors;
  g.poly(diamond(0, 0)).fill(shade(top, 0.72));
  const size = 1 / STONES;
  for (const [tone, light] of [0.92, 1.04, 1.16].entries()) {
    for (let i = 0; i < STONES * STONES; i++) {
      const column = i % STONES;
      const row = Math.floor(i / STONES);
      if ((row * 2 + column * 5 + row * column) % 3 !== tone) continue;
      const u = -0.5 + column * size;
      const v = -0.5 + row * size;
      const [u1, v1] = [u + size * 0.8, v + size * 0.8];
      g.poly(poly(iso(u, v), iso(u1, v), iso(u1, v1), iso(u, v1)));
    }
    g.fill(shade(top, light));
  }
}

/**
 * Trilho de terra batida: uma borda escura e o miolo claro, para parecer
 * afundado. Cada braço é um polígono na perspectiva do tile, não uma linha
 * grossa: a ponta da linha sairia torta, invadindo o tile vizinho.
 */
function drawTrack(g: Graphics, sides: readonly number[]): void {
  if (sides.length === 0) return;
  for (const [half, color] of [[0.155, shade(TRACK, 0.75)], [0.12, TRACK]] as const) {
    g.poly(poly(iso(-half, -half), iso(half, -half), iso(half, half), iso(-half, half)));
    for (const side of sides) {
      const { dx, dy } = ROAD_SIDES[side]!;
      // (dx, dy) aponta para a borda; (dy, dx) é a largura do braço.
      const [au, av, bu, bv] = [dy * half, dx * half, dx * 0.5, dy * 0.5];
      g.poly(poly(iso(-au, -av), iso(au, av), iso(bu + au, bv + av), iso(bu - au, bv - av)));
    }
    g.fill(color);
  }
}

/** Meio-fio nos lados sem ligação: topo claro e, por dentro, a sombra que ele faz. */
function drawCurbs(g: Graphics, sides: readonly number[]): void {
  /** As pontas da aresta de cada lado (na ordem de ROAD_SIDES), recuadas para dentro por `inset`. */
  const edge = (side: number, inset: number): [[number, number], [number, number]] => {
    const k = 0.5 - inset;
    const corners = [iso(-k, -k), iso(k, -k), iso(k, k), iso(-k, k)] as const;
    return [corners[side]!, corners[(side + 1) % 4]!];
  };
  for (let side = 0; side < 4; side++) {
    if (sides.includes(side)) continue;
    const [a, b] = edge(side, 0);
    const [c, d] = edge(side, 0.07);
    const [e, f] = edge(side, 0.11);
    g.poly(poly(c, d, f, e)).fill({ color: 0x2a2418, alpha: 0.35 });
    // Os lados de cima (0 e 3) mostram a face de dentro; os de baixo ficam na sombra.
    g.poly(poly(a, b, d, c)).fill(shade(CURB, side === 0 || side === 3 ? 1.1 : 0.88));
  }
}

/**
 * Estrada, com um movimento para cada formato:
 *  - ponta (1 lado): o viajante vai até o meio e volta;
 *  - reta ou curva (2 lados): o viajante atravessa de um lado ao outro;
 *  - cruzamento (3 ou 4 lados): uma pracinha no meio e a passagem "em turnos",
 *    primeiro quem vai no sentido x, depois quem vai no sentido y, como num
 *    cruzamento de vila em que um espera o outro passar;
 *  - sozinha (0 lados): parada.
 */
export function drawRoad(g: Graphics, frame: number, variant: number): void {
  const sides = roadSides(variant);
  drawPaving(g);

  drawTrack(g, sides);
  drawCurbs(g, sides);

  const point = (side: number): Point => ROAD_SIDES[side]!.point;
  const t = frame / ROAD_FRAMES;

  if (sides.length >= 3) {
    // Pracinha do cruzamento: um degrau de pedra, com a lateral aparecendo embaixo.
    g.poly(diamond(1, 2, 0.34)).fill(SHADOW);
    g.poly(diamond(0, 1, 0.32)).fill(shade(CURB, 0.65));
    g.poly(diamond(0, 0, 0.32)).fill(shade(CURB, 1.12));
    g.poly(diamond(0, 0, 0.17)).fill(shade(CURB, 0.92));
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
