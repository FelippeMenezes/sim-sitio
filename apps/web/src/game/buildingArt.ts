// Arte das construções, quadro a quadro. Cada construção diz quantos quadros
// tem e como desenhar cada um. O IsoRenderer transforma esses desenhos em
// texturas UMA vez, no carregamento, e animar vira só trocar a textura do
// sprite. Por isso o padrão aguenta o mapa inteiro animado em máquina fraca.
//
// Construção parada é só uma animação de 1 quadro: o mesmo caminho serve
// para todas, e dar vida a uma nova é mudar `frames` e o `draw`.

import type { Graphics } from 'pixi.js';
import { BUILDINGS, type BuildingType } from '@sim-sitio/shared';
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
  frames: number;
  /** Desenha o quadro `frame` com o centro do losango do tile em (0, 0). */
  draw(g: Graphics, frame: number): void;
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

/** A arte de cada construção. Para animar uma nova, troque o 1 e o desenho. */
export const BUILDING_ART: Record<BuildingType, BuildingArt> = {
  road: { frames: 1, draw: (g) => drawBlock(g, 'road') },
  house: { frames: 1, draw: (g) => drawBlock(g, 'house') },
  farm: { frames: WHEAT_SWAY.length, draw: drawFarm },
  lumberMill: { frames: 1, draw: (g) => drawBlock(g, 'lumberMill') },
};

/**
 * Qual quadro um tile mostra no tick `tick` do relógio de animação.
 * Somar x + y desencontra os vizinhos: em vez de todas as fazendas
 * balançarem juntas como um robô, uma "onda" de vento atravessa o campo.
 */
export function animationFrame(tick: number, x: number, y: number, frames: number): number {
  return (tick + x + y) % frames;
}
