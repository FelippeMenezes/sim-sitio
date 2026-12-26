// Arte da fazenda: um canteiro de terra elevado, com cerca e espantalho. Com
// trabalhador, tem trigo balançando ao vento e feno. Sem, só a terra arada.

import type { Graphics } from 'pixi.js';
import { BUILDINGS } from '@sim-sitio/shared';
import { SHADOW, drawBox, iso, shade } from './iso3d';

/** Inclinação das espigas em cada quadro: vai com o vento e volta. */
const WHEAT_SWAY = [0, 1, 2, 1];
export const FARM_FRAMES = WHEAT_SWAY.length;

const SOIL = 0x7a5530;
const WOOD = 0x8a6440;
const HAY = 0xd8b548;
/** Altura do canteiro, em pixels. */
const BED = 2;
/** Onde passa cada fileira, de trás para a frente. */
const ROWS = [-0.34, -0.18, -0.02, 0.14, 0.3];

/** Uma fileira de trigo: a sombra no sulco, os talos e as espigas ao vento. */
function drawWheatRow(g: Graphics, v: number, row: number, frame: number): void {
  const wheat = BUILDINGS.farm.colors.top;
  g.moveTo(...iso(-0.4, v + 0.05, BED)).lineTo(...iso(0.4, v + 0.05, BED)).stroke({ width: 2, color: shade(SOIL, 0.6) });

  // Um tom por vez: todos os talos de um tom viram uma forma só, mais barata.
  for (const [tone, light] of [0.62, 0.78, 0.92].entries()) {
    for (let i = tone; i < 24; i += 3) {
      const [x, y] = iso(-0.4 + i * 0.034, v, BED);
      // O vento passa pela fileira: cada trecho está num ponto do balanço.
      const sway = WHEAT_SWAY[(frame + Math.floor(i / 4) + row) % FARM_FRAMES] ?? 0;
      g.moveTo(x, y).lineTo(x + sway * 0.6, y - 5 - (i % 2));
    }
    g.stroke({ width: 1.5, color: shade(wheat, light) });
  }
  for (let i = 0; i < 24; i += 2) {
    const [x, y] = iso(-0.4 + i * 0.034, v, BED);
    const sway = WHEAT_SWAY[(frame + Math.floor(i / 4) + row) % FARM_FRAMES] ?? 0;
    g.rect(Math.round(x + sway * 0.6), Math.round(y - 7), 1, 2);
  }
  g.fill(shade(wheat, 1.1));
}

/** Um sulco de terra arada e vazia: a leira clara no sol e a sombra ao lado. */
function drawFurrow(g: Graphics, v: number): void {
  g.moveTo(...iso(-0.42, v + 0.045, BED)).lineTo(...iso(0.42, v + 0.045, BED)).stroke({ width: 2, color: shade(SOIL, 0.68) });
  g.moveTo(...iso(-0.42, v - 0.01, BED + 1)).lineTo(...iso(0.42, v - 0.01, BED + 1)).stroke({ width: 2, color: shade(SOIL, 1.22) });
}

/** Espantalho no meio do trigo, de braços abertos. */
function drawScarecrow(g: Graphics): void {
  const [x, y] = iso(0.06, -0.1, BED);
  g.rect(x, y - 18, 1.5, 18).fill(shade(WOOD, 0.8));
  g.rect(x - 6, y - 15, 13, 1.5).fill(WOOD);
  g.rect(x - 2, y - 15, 3, 7).fill(0xa8583c).rect(x + 1, y - 15, 2, 7).fill(0x743a28);
  g.rect(x - 1, y - 18, 3, 3).fill(0xe0b48a);
  g.rect(x - 3, y - 19, 7, 1).rect(x - 1, y - 21, 3, 2).fill(0x5a3a20);
}

/** Cerca nos dois lados de trás: na frente, ela taparia o trigo. */
function drawFence(g: Graphics): void {
  for (const z of [3, 6]) {
    g.moveTo(...iso(-0.47, 0.47, z)).lineTo(...iso(-0.47, -0.47, z)).lineTo(...iso(0.47, -0.47, z));
  }
  g.stroke({ width: 1, color: WOOD });
  for (let t = -0.47; t <= 0.48; t += 0.235) {
    for (const [u, v] of [[-0.47, t], [t, -0.47]] as const) {
      const [x, y] = iso(u, v);
      g.rect(Math.round(x) - 1, Math.round(y) - 8, 2, 8);
    }
  }
  g.fill(shade(WOOD, 0.75));
}

/** Fazenda no quadro `frame`, com o centro do losango do tile em (0, 0). */
export function drawFarm(g: Graphics, frame: number, occupied: boolean): void {
  drawBox(g, [-0.48, 0.48], [-0.48, 0.48], [0, BED], SOIL, shade(SOIL, 0.85), shade(SOIL, 0.6));
  drawFence(g);
  ROWS.forEach((v, row) => {
    if (occupied) drawWheatRow(g, v, row, frame);
    else drawFurrow(g, v);
    if (row === 1) drawScarecrow(g);
  });
  if (!occupied) return;
  // Fardos de feno no canto da frente, com a sombra deles.
  g.ellipse(...iso(0.44, 0.36, BED), 6, 2.5).fill(SHADOW);
  drawBox(g, [0.3, 0.45], [0.37, 0.46], [BED, 6], shade(HAY, 1.12), HAY, shade(HAY, 0.65));
}
