// Arte da casa: um chalé medieval com volume, no estilo das construções
// pré-renderizadas dos anos 90 (Age of Empires, RollerCoaster Tycoon). O
// realismo vem da luz de um lado só, da sombra no chão e da textura telha por
// telha, sem contorno preto. Vazia, é parada. Com morador, sai fumaça da chaminé.

import type { Graphics } from 'pixi.js';
import { BUILDINGS } from '@sim-sitio/shared';
import { SHADOW, drawBox, drawCastShadow, drawRoof, iso, poly, shade } from './iso3d';

const TIMBER = 0x5a3a20;
const STONE = 0x9a948a;
const GLASS = 0xf2c65a;
const LEAF = 0x3b7a33;

/** Medidas da casa: `u` e `v` no lote, alturas em pixels. */
const BODY = { u0: -0.32, u1: 0.26, v0: -0.32, v1: 0.18, base: 3, wall: 14, ridge: 28 };
const RIDGE_V = (BODY.v0 + BODY.v1) / 2;
/** O beiral: até onde o telhado passa das paredes. */
const EAVE = { u0: -0.37, u1: 0.31, v: 0.26, z: 11 };

/** Quadrilátero na parede da frente (iluminada), de `u0` a `u1` e de `z0` a `z1`. */
function onFront(g: Graphics, u0: number, u1: number, z0: number, z1: number, color: number, alpha = 1): void {
  const v = BODY.v1;
  g.poly(poly(iso(u0, v, z1), iso(u1, v, z1), iso(u1, v, z0), iso(u0, v, z0))).fill({ color, alpha });
}

/** Quadrilátero na parede lateral (na sombra), de `v0` a `v1` e de `z0` a `z1`. */
function onSide(g: Graphics, v0: number, v1: number, z0: number, z1: number, color: number, alpha = 1): void {
  const u = BODY.u1;
  g.poly(poly(iso(u, v1, z1), iso(u, v0, z1), iso(u, v0, z0), iso(u, v1, z0))).fill({ color, alpha });
}

/** Sombra no chão, caindo para a direita, e o caminho de terra até a porta. */
function drawGround(g: Graphics): void {
  const { u0, u1, v0, v1 } = BODY;
  drawCastShadow(g, [u0, u1 + 0.02], [v0, v1 + 0.04]);
  g.poly(poly(iso(-0.1, v1), iso(0.04, v1), iso(0.07, 0.48), iso(-0.09, 0.48))).fill(0xa58a5c);
  g.poly(poly(iso(0, v1), iso(0.04, v1), iso(0.07, 0.48), iso(0.02, 0.48))).fill(0x8d744b);
}

/** Paredes de reboco com base de pedra, vigas aparentes, porta e janelas. */
function drawWalls(g: Graphics): void {
  const { u0, u1, v0, v1, base, wall, ridge } = BODY;
  const { colors } = BUILDINGS.house;

  onFront(g, u0, u1, 0, wall, colors.left);
  g.poly(poly(iso(u1, v1, wall), iso(u1, RIDGE_V, ridge), iso(u1, v0, wall), iso(u1, v0), iso(u1, v1))).fill(
    shade(colors.right, 0.85),
  );

  // Base de pedra, com blocos de tons alternados.
  for (let i = 0; i < 8; i++) {
    const step = (u1 - u0) / 8;
    onFront(g, u0 + i * step, u0 + (i + 1) * step, 0, base, shade(STONE, i % 2 ? 1 : 0.88));
  }
  for (let i = 0; i < 6; i++) {
    const step = (v1 - v0) / 6;
    onSide(g, v0 + i * step, v0 + (i + 1) * step, 0, base, shade(STONE, i % 2 ? 0.66 : 0.58));
  }

  // Vigas: cantos, meio e travessas. Na lateral, tons mais escuros.
  const beam = 0.035;
  for (const u of [u0, -0.14, 0.07, u1 - beam]) onFront(g, u, u + beam, base, wall, TIMBER);
  const dark = shade(TIMBER, 0.7);
  for (const v of [v0, v1 - beam]) onSide(g, v, v + beam, base, wall, dark);
  onSide(g, v0, v1, wall - 1, wall + 1, dark);
  onSide(g, RIDGE_V - beam / 2, RIDGE_V + beam / 2, wall, ridge - 3, dark);

  // Porta, com uma fresta de luz à esquerda, e as janelas acesas.
  onFront(g, -0.1, 0.05, 0, 10, shade(TIMBER, 0.75));
  onFront(g, -0.08, 0.03, 0, 9, 0x7d5230);
  onFront(g, -0.08, -0.055, 0, 9, 0x96683f);
  for (const u of [-0.27, 0.12]) {
    onFront(g, u, u + 0.11, 5, 10, TIMBER);
    onFront(g, u + 0.02, u + 0.09, 6, 9, GLASS);
  }
  onSide(g, -0.15, 0.01, 5, 11, dark);
  onSide(g, -0.13, -0.01, 6, 10, shade(GLASS, 0.85));

  // Sombra do beiral sobre a parede: é o que "descola" o telhado da casa.
  onFront(g, u0, u1, wall - 4, wall, 0x2a1c10, 0.28);
}

/** Telhado de telhas de barro. Atrás, termina rente à parede: maior, sobraria solto no ar. */
function drawTiles(g: Graphics): void {
  drawRoof(g, {
    u: [EAVE.u0, EAVE.u1],
    ridge: { v: RIDGE_V, z: BODY.ridge },
    eave: { v: EAVE.v, z: EAVE.z },
    backV: BODY.v0 - 0.02,
    rows: 6,
    columns: 11,
    color: BUILDINGS.house.colors.top,
  });
}

/** Chaminé de pedra atravessando o telhado, com a boca escura. */
function drawChimney(g: Graphics): void {
  const [u, v]: [readonly [number, number], readonly [number, number]] = [[-0.24, -0.13], [-0.08, 0.03]];
  drawBox(g, u, v, [20, 31], STONE, shade(STONE, 1.05), shade(STONE, 0.62));
  for (const z of [24, 28]) {
    g.moveTo(...iso(u[0], v[1], z)).lineTo(...iso(u[1], v[1], z)).lineTo(...iso(u[1], v[0], z));
  }
  g.stroke({ width: 1, color: 0x3c3831, alpha: 0.45 });
  drawBox(g, [u[0] - 0.015, u[1] + 0.015], [v[0] - 0.015, v[1] + 0.015], [30, 32], shade(STONE, 1.2), STONE, shade(STONE, 0.6));
  g.poly(poly(iso(-0.215, -0.055, 32), iso(-0.155, -0.055, 32), iso(-0.155, 0.005, 32), iso(-0.215, 0.005, 32))).fill(0x1f1a16);
}

/** Um arbusto redondo: escuro embaixo à direita, claro onde bate o sol. */
function drawBush(g: Graphics, u: number, v: number, radius: number): void {
  const [x, y] = iso(u, v);
  g.ellipse(x + 2, y, radius + 1, radius / 2).fill(SHADOW);
  g.circle(x, y - radius * 0.7, radius).fill(shade(LEAF, 0.72));
  g.circle(x - 0.8, y - radius * 0.7 - 0.8, radius * 0.72).fill(LEAF);
  g.circle(x - 1.5, y - radius * 0.7 - 1.5, radius * 0.35).fill(shade(LEAF, 1.4));
}

/** Quadros da fumaça. O último emenda no primeiro. */
export const SMOKE_FRAMES = 8;
const PUFFS = 3;

/** Um rolo de fumaça: posição, tamanho e transparência. */
export interface Puff {
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

/**
 * Onde está cada rolo de fumaça no quadro. Em um ciclo, cada um chega ao lugar
 * do seguinte, e por isso o fim emenda no começo. Ao subir, cresce, some aos
 * poucos e vai para a direita, com o mesmo vento das árvores.
 */
export function smokePuffs(frame: number): Puff[] {
  const [x, y] = iso(-0.185, -0.025, 33);
  return Array.from({ length: PUFFS }, (_, i) => {
    const t = (i + (frame % SMOKE_FRAMES) / SMOKE_FRAMES) / PUFFS;
    return { x: x + 9 * t * t, y: y - 1 - 14 * t, radius: 1.6 + 2.4 * t, alpha: 0.75 * (1 - t) };
  });
}

/** Desenha a fumaça: cada rolo com um lado no sol. */
function drawSmoke(g: Graphics, frame: number): void {
  for (const { x, y, radius, alpha } of smokePuffs(frame)) {
    g.circle(x, y, radius).fill({ color: 0xb9bcc2, alpha });
    g.circle(x - radius * 0.3, y - radius * 0.3, radius * 0.6).fill({ color: 0xf1f2f4, alpha });
  }
}

/** Desenha a casa com o centro do losango do tile em (0, 0), de trás para a frente. */
export function drawHouse(g: Graphics, frame: number, occupied: boolean): void {
  drawGround(g);
  drawWalls(g);
  drawTiles(g);
  drawChimney(g);
  if (occupied) drawSmoke(g, frame);
  drawBush(g, -0.27, 0.3, 4);
  drawBush(g, 0.2, 0.28, 3);
}
