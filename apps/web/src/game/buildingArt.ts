// Catálogo da arte das construções. O desenho de cada uma fica no arquivo dela
// (houseArt.ts, farmArt.ts, roadArt.ts, lumberMillArt.ts). Cada construção diz quantos quadros
// tem e como desenhar cada um. O IsoRenderer transforma esses desenhos em
// texturas UMA vez, no carregamento, e animar vira só trocar a textura do
// sprite. Por isso o padrão aguenta o mapa inteiro animado em máquina fraca.
//
// Construção parada é só uma animação de 1 quadro: o mesmo caminho serve
// para todas, e dar vida a uma nova é mudar `frames` e o `draw`.
//
// Casa, fazenda e serraria têm um desenho para quando estão vazias e outro para
// quando há gente. A estrada muda conforme a vizinhança: é
// reta, curva, ponta ou cruzamento dependendo de onde há outras estradas.
// Isso é a "variante" do tile (veja tileVariant).

import type { Graphics } from 'pixi.js';
import { isInsideMap, tileIndex, type BuildingType, type Tile } from '@sim-sitio/shared';
import { FARM_FRAMES, drawFarm } from './farmArt';
import { SMOKE_FRAMES, drawHouse } from './houseArt';
import { TILE_H, TILE_W } from './iso';
import { MILL_FRAMES, drawLumberMill } from './lumberMillArt';
import { ROAD_FRAMES, ROAD_SIDES, drawRoad, roadConnections, type Point } from './roadArt';

/**
 * Retângulo comum a todas as texturas, relativo ao CENTRO do losango do tile.
 * Fixo de propósito: se cada quadro tivesse o próprio tamanho, a construção
 * "pularia" na tela ao trocar de quadro. A folga em cima cabe a mais alta
 * (casa, com a chaminé a 32 px).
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
  /** Passos do relógio que cada quadro dura (1 se omitido). Mais = mais lento e mais barato. */
  ticksPerFrame?: number;
}

/** Variantes de casa, fazenda e serraria: sem ninguém ou com pelo menos 1 pessoa. */
export const EMPTY = 0;
export const OCCUPIED = 1;

// --- Catálogo ----------------------------------------------------------------

/** A arte de cada construção. */
export const BUILDING_ART: Record<BuildingType, BuildingArt> = {
  road: { frames: (variant) => (roadConnections(variant) === 0 ? 1 : ROAD_FRAMES), draw: drawRoad },
  // Sem ninguém, 1 quadro só: construção vazia não gasta processador.
  // A fumaça é lenta porque a casa é o que mais se repete no mapa.
  house: {
    frames: (variant) => (variant === OCCUPIED ? SMOKE_FRAMES : 1),
    draw: (g, frame, variant) => drawHouse(g, frame, variant === OCCUPIED),
    ticksPerFrame: 2,
  },
  farm: {
    frames: (variant) => (variant === OCCUPIED ? FARM_FRAMES : 1),
    draw: (g, frame, variant) => drawFarm(g, frame, variant === OCCUPIED),
  },
  lumberMill: {
    frames: (variant) => (variant === OCCUPIED ? MILL_FRAMES : 1),
    draw: (g, frame, variant) => drawLumberMill(g, frame, variant === OCCUPIED),
  },
};

/**
 * A variante de um tile. Casa, fazenda e serraria têm duas: vazia ou ocupada.
 * A da estrada não depende de gente, e sim dos vizinhos. É uma soma de bits: 1 se há estrada em cima-direita, 2 em baixo-direita, 4 em
 * baixo-esquerda e 8 em cima-esquerda. Ex.: 1 + 4 = 5 é uma reta, 15 é um
 * cruzamento completo.
 */
export function tileVariant(
  tiles: readonly Tile[],
  size: number,
  x: number,
  y: number,
  occupied = false,
): number {
  if (tiles[tileIndex(size, x, y)] !== 'road') return occupied ? OCCUPIED : EMPTY;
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
