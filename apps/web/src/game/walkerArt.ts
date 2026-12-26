// Arte do morador: uma pessoa de 14 pixels feita de retângulos (pixel art), no
// estilo dos visitantes do RollerCoaster Tycoon. Anda em 4 direções, com pernas,
// braços e balanço do corpo, e mostra a profissão: chapéu e ferramenta na ida,
// produção nas costas na volta.
//
// Tudo é desenhado UMA vez, numa folha por roupa e função. Andar é só escolher
// outro recorte da folha.

import type { Graphics } from 'pixi.js';
import type { JobType } from '@sim-sitio/shared';
import { SHADOW, shade } from './iso3d';

/** Área de cada recorte, com os pés em (0, 0). A folga evita que um recorte vaze no outro. */
export const WALKER_FRAME = { x: -10, y: -20, width: 20, height: 24 } as const;
/** Quadros da passada: pé direito, passagem, pé esquerdo, passagem. */
export const WALKER_STEPS = 4;
/** Para onde a pessoa anda na tela, em sentido horário a partir de "descendo à direita". */
export const WALKER_DIRECTIONS = 4;

/** O que muda de um recorte para o outro na folha. */
export interface WalkerCell {
  /** 0 desce à direita, 1 desce à esquerda, 2 sobe à esquerda, 3 sobe à direita. */
  direction: number;
  step: number;
  /** Voltando do trabalho, com a produção? */
  returning: boolean;
}

/** Aparência de um morador. */
interface Look {
  shirt: number;
  pants: number;
  hair: number;
  skin: number;
  /** Usa vestido comprido em vez de calça. */
  dress?: boolean;
}

/**
 * As aparências, em ordem fixa: a do morador sai do id dele. Os nomes do painel
 * (ui/residents.ts) alternam entre masculino e feminino, e os vestidos seguem a
 * mesma alternância. Por isso a quantidade precisa ser par.
 */
export const LOOKS: readonly Look[] = [
  { shirt: 0xc4493a, pants: 0x4a3a2c, hair: 0x3a2618, skin: 0xe6b98f },
  { shirt: 0x4f77b8, pants: 0x3c5c92, hair: 0x7a4a24, skin: 0xf0c8a0, dress: true },
  { shirt: 0xe0d6bd, pants: 0x5b6470, hair: 0x1f1712, skin: 0x8d5a3a },
  { shirt: 0xd9a636, pants: 0xb58428, hair: 0x2a1c14, skin: 0xb97f55, dress: true },
  { shirt: 0x5c9a4a, pants: 0x3f4a5c, hair: 0xc08a3e, skin: 0xf0c8a0 },
  { shirt: 0x9a5fa8, pants: 0x7a4687, hair: 0x4a2c1a, skin: 0x9c6844, dress: true },
];

/** Índice da aparência de um morador. */
export const lookOf = (id: number): number => Math.max(0, id - 1) % LOOKS.length;

/** Posição de um recorte na lista da folha. */
export function cellIndex({ direction, step, returning }: WalkerCell): number {
  return (direction * 2 + (returning ? 1 : 0)) * WALKER_STEPS + step;
}

/** Todos os recortes da folha, na ordem de `cellIndex`. */
export const WALKER_CELLS: readonly WalkerCell[] = Array.from(
  { length: WALKER_DIRECTIONS * 2 * WALKER_STEPS },
  (_, i) => ({
    direction: Math.floor(i / (2 * WALKER_STEPS)),
    returning: Math.floor(i / WALKER_STEPS) % 2 === 1,
    step: i % WALKER_STEPS,
  }),
);

const WOOD = 0x8a5a30;
const METAL = 0xc9d0d6;
const STRAW = 0xe3c064;
const FELT = 0x47603a;

/** Desenha um recorte: o morador numa direção, num passo da caminhada, com ou sem a produção. */
export function drawWalker(g: Graphics, { direction, step, returning }: WalkerCell, look: number, job: JobType): void {
  const { shirt, pants, hair, skin, dress } = LOOKS[look]!;
  const side = direction === 0 || direction === 3 ? 1 : -1; // lado da tela para onde anda
  const away = direction >= 2; // sobe na tela: vemos as costas
  // Passada: 1 = perna A na frente, -1 = perna B na frente, 0 = pernas se cruzando.
  const swing = step === 0 ? 1 : step === 2 ? -1 : 0;
  // O corpo sobe 1 pixel quando as pernas se cruzam. É esse balanço que dá peso ao andar.
  const top = swing === 0 ? -1 : 0;

  g.ellipse(2, 0.5, 4.5, 1.8).fill(SHADOW);

  // A carga no lado oposto a quem olha vem antes do corpo, para ficar atrás dele.
  if (!away) drawLoad(g, job, returning, side, top, away);

  const legs = dress ? shade(skin, 0.8) : pants;
  drawLeg(g, -2, swing, step === 3, side, away, shade(legs, 0.72));
  drawLeg(g, 0, -swing, step === 1, side, away, legs);
  if (dress) {
    // A saia abre até a canela e acompanha a perna da frente.
    const hem = -3 + (swing > 0 ? side : 0);
    g.rect(-2, -6 + top, 4, 2).fill(pants);
    g.rect(-3, -4 + top, 3, 1).rect(hem, -3 + top, 3, 2).fill(pants);
    g.rect(0, -4 + top, 3, 1).rect(hem + 3, -3 + top, 3, 2).fill(shade(pants, 0.75));
  }

  // Tronco: a luz vem da esquerda, como no resto do mapa.
  g.rect(-2, -10 + top, 2, 5).fill(shirt);
  g.rect(0, -10 + top, 2, 5).fill(shade(shirt, 0.75));

  // Braços ao contrário das pernas. Um deles segura a carga no ombro.
  drawArm(g, -3, -swing * side, top, shirt, skin);
  g.rect(2, -10 + top, 1, 2).fill(shade(shirt, 0.6));
  g.rect(2 - (side < 0 ? 1 : 0), -8 + top, 1, 1).fill(shade(skin, 0.85));

  drawHead(g, top, side, away, hair, skin, job);
  if (away) drawLoad(g, job, returning, side, top, away);
}

/** Uma perna: a coxa acompanha metade da passada e o pé, ela toda. `lifted` tira o pé do chão. */
function drawLeg(g: Graphics, x: number, swing: number, lifted: boolean, side: number, away: boolean, color: number): void {
  const foot = x + swing * 2 * side;
  // Quem desce a tela tem o pé da frente mais embaixo; quem sobe, mais em cima.
  const y = (away ? -swing : swing) > 0 ? 1 : 0;
  const lift = lifted ? 1 : 0;
  g.rect(x + swing * side, -5, 2, 3).fill(color);
  g.rect(foot, -3, 2, 2 + y - lift).fill(color);
  g.rect(foot, -1 + y - lift, 2, 1).fill(0x2a1d14); // bota
}

/** O braço livre, que balança para a frente e para trás. */
function drawArm(g: Graphics, x: number, swing: number, top: number, shirt: number, skin: number): void {
  g.rect(x, -10 + top, 1, 2).fill(shade(shirt, 1.15));
  g.rect(x + swing, -8 + top, 1, 2).fill(shade(shirt, 1.15));
  g.rect(x + swing, -6 + top, 1, 1).fill(skin);
}

/** A cabeça, com o rosto virado para onde anda e o chapéu da profissão. */
function drawHead(g: Graphics, top: number, side: number, away: boolean, hair: number, skin: number, job: JobType): void {
  const y = -14 + top;
  g.rect(-2, y, 4, 4).fill(hair);
  if (away) {
    g.rect(-1, y + 3, 2, 1).fill(shade(skin, 0.85)); // nuca
  } else {
    const face = side > 0 ? -1 : -2;
    g.rect(face, y + 1, 3, 3).fill(skin);
    g.rect(side > 0 ? 1 : -2, y + 2, 1, 1).fill(0x2a1d14); // olho
  }
  if (job === 'farm') {
    g.rect(-4, y, 8, 1).fill(shade(STRAW, 0.8)); // aba do chapéu de palha
    g.rect(-2, y - 2, 4, 2).fill(STRAW);
    g.rect(1, y - 2, 1, 2).fill(shade(STRAW, 0.85));
  } else {
    g.rect(-2, y - 1, 4, 2).fill(FELT); // gorro
    g.rect(1, y - 1, 1, 2).fill(shade(FELT, 0.75));
  }
}

/** O que leva: a ferramenta no ombro na ida; o feixe de trigo ou a tora na volta. */
function drawLoad(g: Graphics, job: JobType, returning: boolean, side: number, top: number, away: boolean): void {
  const back = -side; // a carga fica para trás de quem anda
  /** Retângulo medido a partir das costas, já espelhado para o lado certo. */
  const rect = (x: number, y: number, w: number, h: number) => g.rect(back > 0 ? x : -x - w, y + top, w, h);

  if (!returning) {
    // Cabo na diagonal, do peito até acima do ombro.
    rect(1, -9, 1, 2).fill(WOOD);
    rect(2, -11, 1, 2).fill(WOOD);
    rect(3, -13, 1, 2).fill(WOOD);
    rect(4, -15, 1, 2).fill(WOOD);
    if (job === 'farm') {
      rect(3, -16, 5, 1).fill(METAL); // forcado de três dentes
      for (const x of [3, 5, 7]) rect(x, -18, 1, 2).fill(METAL);
    } else {
      rect(4, -16, 3, 3).fill(METAL); // machado
      rect(7, -15, 1, 2).fill(shade(METAL, 0.8));
    }
  } else if (job === 'farm') {
    rect(1, -11, 4, 6).fill(STRAW);
    rect(4, -11, 1, 6).fill(shade(STRAW, 0.75));
    rect(1, -8, 4, 1).fill(WOOD); // o barbante do feixe
    rect(2, -13, 1, 2).fill(STRAW);
    rect(4, -12, 1, 1).fill(STRAW);
  } else {
    // A tora atravessa o ombro, um pouco inclinada como a rua.
    const slope = away ? 1 : -1;
    rect(-4, -11 - slope, 3, 3).fill(shade(WOOD, 1.1));
    rect(-1, -11, 4, 3).fill(WOOD);
    rect(3, -11 + slope, 3, 3).fill(shade(WOOD, 0.85));
    rect(6, -11 + slope, 1, 3).fill(0xd9b27c); // miolo claro da madeira cortada
  }
}
