// Catálogo da arte das construções e árvores: qual animação da folha de sprites
// cada uma mostra. As imagens são modelos 3D fotografados (apps/web/art), como
// nos jogos dos anos 2000: o jogo só cola a foto, e por isso o mapa cheio roda em
// máquina fraca. Construção parada é só uma animação de 1 quadro.
//
// Casa, fazenda e serraria têm um desenho para quando estão vazias e outro para
// quando há gente. A estrada continua desenhada em código (roadArt.ts) e muda
// conforme a vizinhança: reta, curva, ponta ou cruzamento (veja tileVariant).

import { isInsideMap, tileIndex, type BuildingType, type Tile } from '@sim-sitio/shared';
import { ROAD_SIDES, type Point } from './roadArt';
import type { SpriteName } from './spriteAtlas';

/** Variantes de casa, fazenda e serraria: sem ninguém ou com pelo menos 1 pessoa. */
export const EMPTY = 0;
export const OCCUPIED = 1;

/** O nome, na folha de sprites, de uma construção nesta variante. */
export function buildingSprite(type: Exclude<BuildingType, 'road'>, variant: number): SpriteName {
  return `${type}:${variant === OCCUPIED ? 'occupied' : 'empty'}`;
}

/**
 * Passos do relógio que cada quadro dura. Mais = mais lento e mais barato. A
 * fumaça é lenta porque a casa é o que mais se repete no mapa.
 */
export function ticksPerFrame(type: BuildingType): number {
  return type === 'house' ? 2 : 1;
}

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
