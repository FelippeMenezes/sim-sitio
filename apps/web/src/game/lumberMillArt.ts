// Arte da serraria: um galpão de tábuas com uma bancada na frente. Com
// trabalhador, a tora avança, a serra gira e a serragem voa. Sem, está tudo
// parado: porta fechada, janela apagada e bancada vazia. Tudo é forma
// geométrica desenhada uma vez por quadro: nenhuma imagem para baixar.

import type { Graphics } from 'pixi.js';
import { BUILDINGS } from '@sim-sitio/shared';
import { TILE_W } from './iso';
import { drawBox, drawCastShadow, drawRoof, iso, poly, shade } from './iso3d';

/** Quadros do ciclo. O último emenda no primeiro sem "pulo". */
export const MILL_FRAMES = 8;

const DIRT = 0xa58a5c;
const SAWDUST = 0xe6cd92;
const BARK = 0x6b4526;
const PLANK = 0xd9ae6c;
const PLANK_SIDE = 0xb4854a;
const STEEL = 0xc9d1d6;
const DARK = 0x2a1c10;

// --- Galpão ------------------------------------------------------------------

const SHED = { u0: -0.4, u1: 0.4, v0: -0.42, v1: -0.02, wall: 13, ridge: 25 };

/** O galpão, que não se mexe. Aberto e aceso se `occupied`; fechado e escuro se não. */
function drawShed(g: Graphics, occupied: boolean): void {
  const { u0, u1, v0, v1, wall, ridge } = SHED;
  const { colors } = BUILDINGS.lumberMill;
  const middle = (v0 + v1) / 2;
  const right = shade(colors.right, 0.8);
  /** Um trecho da parede da frente, de `from` a `to`, até a altura `z1`. */
  const front = (from: number, to: number, z0: number, z1: number) =>
    poly(iso(from, v1, z1), iso(to, v1, z1), iso(to, v1, z0), iso(from, v1, z0));

  // Parede da frente (no sol), tábua por tábua.
  const boards = 9;
  const step = (u1 - u0) / boards;
  for (let i = 0; i < boards; i++) {
    g.poly(front(u0 + i * step, u0 + (i + 1) * step, 0, wall)).fill(shade(colors.left, [1.08, 0.96, 1.02][i % 3]!));
  }
  // Lateral (na sombra), que sobe até a cumeeira.
  g.poly(poly(iso(u1, v1, wall), iso(u1, middle, ridge), iso(u1, v0, wall), iso(u1, v0), iso(u1, v1))).fill(right);
  for (let v = v0 + 0.08; v < v1; v += 0.08) g.moveTo(...iso(u1, v, wall)).lineTo(...iso(u1, v));
  g.stroke({ width: 1, color: shade(right, 0.75) });

  // Porta (aberta mostra o escuro de dentro) e a janela da lateral com moldura.
  g.poly(front(-0.19, 0.19, 0, 11)).fill(shade(colors.left, 0.6));
  g.poly(front(-0.16, 0.16, 0, 10)).fill(occupied ? DARK : shade(colors.left, 0.82));
  if (!occupied) {
    // Porta fechada: a fresta entre as duas folhas e a tranca.
    g.poly(front(-0.01, 0.01, 0, 10)).fill(DARK);
    g.poly(front(-0.13, 0.13, 5, 6.5)).fill(shade(colors.left, 0.5));
  }
  g.poly(poly(iso(u1, -0.12, 13), iso(u1, -0.32, 13), iso(u1, -0.32, 5), iso(u1, -0.12, 5))).fill(shade(right, 0.55));
  g.poly(poly(iso(u1, -0.15, 12), iso(u1, -0.29, 12), iso(u1, -0.29, 6), iso(u1, -0.15, 6))).fill(occupied ? 0xdda94e : 0x2b2f36);
  // Sombra do beiral na parede.
  g.poly(front(u0, u1, wall - 4, wall)).fill({ color: DARK, alpha: 0.3 });

  drawRoof(g, {
    u: [u0 - 0.05, u1 + 0.05],
    ridge: { v: middle, z: ridge },
    eave: { v: v1 + 0.06, z: wall - 2 },
    backV: v0 - 0.02,
    rows: 5,
    columns: 12,
    color: shade(colors.top, 1.15),
  });
}

// --- Bancada em produção ------------------------------------------------------

const BENCH = { u0: -0.46, u1: 0.46, v0: 0.14, v1: 0.3, z: 5 };
const LOG_LENGTH = 0.38;
/** Distância entre o começo de uma tora e o da seguinte. */
const LOG_PERIOD = 0.5;

/** Um pedaço de madeira na bancada, de `from` a `to` no eixo `u`. */
export interface WoodPiece {
  from: number;
  to: number;
  /** Já passou pela serra (que fica em u = 0)? */
  sawn: boolean;
}

/**
 * A madeira visível na bancada em cada quadro. As toras andam como numa
 * esteira: em um ciclo, cada uma ocupa o lugar da próxima, e por isso o fim
 * emenda no começo. A parte que passou da serra vira tábua.
 */
export function woodOnBench(frame: number): WoodPiece[] {
  const shift = ((frame % MILL_FRAMES) / MILL_FRAMES) * LOG_PERIOD;
  const pieces: WoodPiece[] = [];
  for (let start = BENCH.u0 - LOG_PERIOD + shift; start < BENCH.u1; start += LOG_PERIOD) {
    const from = Math.max(start, BENCH.u0);
    const to = Math.min(start + LOG_LENGTH, BENCH.u1);
    if (from < Math.min(to, 0)) pieces.push({ from, to: Math.min(to, 0), sawn: false });
    if (Math.max(from, 0) < to) pieces.push({ from: Math.max(from, 0), to, sawn: true });
  }
  return pieces;
}

/** A serra circular, de pé no meio da bancada, com os dentes girados conforme o quadro. */
function drawBlade(g: Graphics, frame: number): void {
  const teeth = 8;
  // Em um ciclo gira 3 dentes exatos: o desenho do fim é igual ao do começo.
  const turn = ((frame % MILL_FRAMES) / MILL_FRAMES) * 3 * ((Math.PI * 2) / teeth);
  const v = (BENCH.v0 + BENCH.v1) / 2;
  const points: [number, number][] = [];
  for (let i = 0; i < teeth * 2; i++) {
    const radius = i % 2 === 0 ? 8 : 5.5;
    const angle = turn + (i * Math.PI) / teeth;
    points.push(iso((Math.cos(angle) * radius) / (TILE_W / 2), v, BENCH.z + 4 + Math.sin(angle) * radius));
  }
  g.poly(poly(...points)).fill(STEEL).stroke({ width: 1, color: shade(STEEL, 0.6) });
  // O eixo: sem ele, a lâmina vira uma mancha clara neste tamanho.
  const [x, y] = iso(0, v, BENCH.z + 5);
  g.rect(Math.round(x) - 1, Math.round(y) - 1, 2, 2).fill(DARK);
}

/** Lascas de serragem: saem da serra, sobem e caem. Cada uma num ponto do voo. */
function drawSawdust(g: Graphics, frame: number): void {
  for (let i = 0; i < 4; i++) {
    const t = ((frame + i * 2) % MILL_FRAMES) / MILL_FRAMES;
    const [x, y] = iso(-0.04 - t * 0.22, 0.3 + t * 0.12, 11 + 22 * t - 33 * t * t);
    g.rect(Math.round(x), Math.round(y), 2, 1);
  }
  g.fill(SAWDUST);
}

/** Serraria no quadro `frame`, com o centro do losango do tile em (0, 0). */
export function drawLumberMill(g: Graphics, frame: number, occupied: boolean): void {
  // Pátio de terra batida, com serragem acumulada na frente da bancada.
  g.poly(poly(iso(-0.48, -0.48), iso(0.48, -0.48), iso(0.48, 0.48), iso(-0.48, 0.48))).fill(DIRT);
  // Marcas de uso no chão, para a terra não parecer papelão.
  for (const [u, v, w] of [[-0.42, 0.1, 6], [0.3, 0.12, 5], [-0.3, 0.44, 4], [0.02, 0.46, 6]] as const) {
    const [x, y] = iso(u, v);
    g.rect(Math.round(x), Math.round(y), w, 1);
  }
  g.fill(shade(DIRT, 0.82));
  drawCastShadow(g, [SHED.u0, SHED.u1], [SHED.v0, SHED.v1]);
  g.ellipse(...iso(-0.08, 0.38), 9, 3).fill(SAWDUST);

  drawShed(g, occupied);

  const { u0, u1, v0, v1, z } = BENCH;
  drawBox(g, [u0, u1], [v0, v1], [2, z], 0x8f6a3f, 0x6e4e2b, 0x46301a);
  drawBlade(g, frame);
  for (const { from, to, sawn } of occupied ? woodOnBench(frame) : []) {
    if (sawn) drawBox(g, [from, to], [v0 + 0.03, v1 - 0.01], [z, z + 2], PLANK, PLANK_SIDE, shade(PLANK_SIDE, 0.7));
    else drawBox(g, [from, to], [v0 + 0.04, v1 - 0.01], [z, z + 4], 0x8a5c34, BARK, shade(PLANK, 0.8));
  }
  if (occupied) drawSawdust(g, frame);

  // Tábuas prontas, empilhadas no canto da frente.
  drawBox(g, [0.14, 0.44], [0.35, 0.45], [0, 2], PLANK, PLANK_SIDE, shade(PLANK_SIDE, 0.65));
  drawBox(g, [0.17, 0.44], [0.35, 0.45], [2, 4], 0xe4bd7e, 0x9c7038, 0x69491f);
}
