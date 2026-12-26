// Modelo da fazenda: lavoura cercada, com espantalho. Com trabalhador, tem trigo
// maduro balançando ao vento e feno. Sem, só a terra arada.

import { plain, soil, wood } from './materials.ts';
import { beam, px } from './parts.ts';
import { block, ellipsoid, normalize, axesAlong, randomizer, rod, type Shape, type Vec } from './raytracer.ts';

/** Quanto o trigo inclina em cada quadro: vai com o vento e volta. */
const SWAY = [0, 0.5, 1, 0.5];
export const FARM_FRAMES = SWAY.length;

const BED = px(2);
const ROWS = [-0.35, -0.21, -0.07, 0.07, 0.21, 0.35];

/** Uma fileira de trigo. A semente é fixa: entre quadros, só o vento muda. */
function wheatRow(y: number, row: number, frame: number): Shape[] {
  const random = randomizer(100 + row);
  const shapes: Shape[] = [];
  for (let i = 0; i < 62; i++) {
    const x = -0.42 + i * 0.0136 + random() * 0.01;
    const foot: Vec = [x, y + (random() - 0.5) * 0.075, BED + 0.02];
    const height = 0.13 + random() * 0.05;
    // Cada trecho da fileira está num ponto do balanço: é a onda do vento.
    const sway = SWAY[(frame + Math.floor(i / 16) + row) % FARM_FRAMES]! * 0.026;
    const lean: Vec = [sway + (random() - 0.5) * 0.03, -sway * 0.8 + (random() - 0.5) * 0.02, height];
    const tip: Vec = [foot[0] + lean[0], foot[1] + lean[1], foot[2] + lean[2]];
    const tint = 0.8 + random() * 0.4;
    shapes.push(rod(foot, tip, 0.005, 0.0035, plain(0xe0b84a, tint)));
    shapes.push(ellipsoid(tip, [0.0085, 0.0085, 0.028], plain(0xffe07a, tint * 1.25), axesAlong(normalize(lean))));
  }
  return shapes;
}

/** Cerca de tábuas nos dois lados de trás: na frente, taparia o trigo. */
function fence(): Shape[] {
  const shapes: Shape[] = [];
  const E = 0.468;
  for (const z of [px(4), px(7)]) {
    shapes.push(beam([-E, E, z], [-E, -E, z], 0.009, wood(0xa0774c, 1)));
    shapes.push(beam([-E, -E, z], [E, -E, z], 0.009, wood(0xa0774c, 0)));
  }
  for (let i = 0; i < 6; i++) {
    const t = -E + (i * 2 * E) / 5;
    const post = wood(0x8a633d, 2, 0.9 + (i % 3) * 0.1);
    shapes.push(rod([-E, t, 0], [-E, t, px(9)], 0.016, 0.014, post), rod([t, -E, 0], [t, -E, px(9)], 0.016, 0.014, post));
  }
  return shapes;
}

/** Espantalho de braços abertos, com chapéu de palha. */
function scarecrow([x, y]: readonly [number, number]): Shape[] {
  const straw = plain(0xe0bd62);
  return [
    rod([x, y, 0], [x, y, px(17)], 0.011, 0.01, wood(0x7a5531, 2)),
    beam([x - 0.13, y + 0.0, px(13.5)], [x + 0.13, y, px(13.5)], 0.009, wood(0x7a5531, 0)),
    rod([x, y, px(8)], [x, y, px(14.5)], 0.055, 0.04, plain(0xb14a34)),
    rod([x - 0.1, y, px(13.5)], [x + 0.1, y, px(13.5)], 0.024, 0.024, plain(0xb14a34)),
    ellipsoid([x, y, px(17)], [0.036, 0.036, 0.042], plain(0xe6c594)),
    rod([x, y, px(18)], [x, y, px(18.4)], 0.075, 0.07, straw),
    rod([x, y, px(18.4)], [x, y, px(21)], 0.038, 0.018, straw),
  ];
}

/** Monta a fazenda no quadro `frame`. */
export function farmModel(occupied: boolean, frame: number): Shape[] {
  const earth = soil(occupied ? 0xa87a48 : 0x9a6a40);
  const shapes: Shape[] = [block([-0.485, 0.485], [-0.485, 0.485], [0, BED], earth), ...fence()];
  ROWS.forEach((y, row) => {
    shapes.push(ellipsoid([0, y, BED], [0.47, 0.048, occupied ? 0.022 : 0.06], earth));
    if (occupied) shapes.push(...wheatRow(y, row, frame));
  });
  shapes.push(...scarecrow([0.0, -0.14]));
  if (occupied) {
    // Fardos redondos de feno na beira da rua.
    for (const [x, y] of [[0.37, 0.41], [0.24, 0.43]] as const) {
      shapes.push(rod([x, y - 0.045, BED + 0.055], [x, y + 0.045, BED + 0.055], 0.056, 0.056, wood(0xe2bd5c, 0)));
    }
  }
  return shapes;
}
