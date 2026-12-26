// O catálogo do morador: aparências e a ordem dos recortes na folha de sprites.
// O boneco em si é um modelo 3D fotografado (apps/web/art/walkerModel.ts). Andar
// é só escolher outro recorte.

import type { JobType } from '@sim-sitio/shared';
import type { Area } from './spriteAtlas';

/** Área de cada recorte, com os pés em (0, 0). Sobra à direita para a sombra. */
export const WALKER_FRAME: Area = { x: -10, y: -22, width: 30, height: 28 };
/** Quadros da passada: um pé, passagem, o outro pé, passagem. */
export const WALKER_STEPS = 4;
/** Para onde a pessoa anda na tela, em sentido horário a partir de "descendo à direita". */
export const WALKER_DIRECTIONS = 4;

/** O que muda de um recorte para o outro. */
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

/** Posição de um recorte entre os 32 de uma pessoa. */
export function cellIndex({ direction, step, returning }: WalkerCell): number {
  return (direction * 2 + (returning ? 1 : 0)) * WALKER_STEPS + step;
}

/** Os 32 recortes de uma pessoa, na ordem de `cellIndex`. */
export const WALKER_CELLS: readonly WalkerCell[] = Array.from(
  { length: WALKER_DIRECTIONS * 2 * WALKER_STEPS },
  (_, i) => ({
    direction: Math.floor(i / (2 * WALKER_STEPS)),
    returning: Math.floor(i / WALKER_STEPS) % 2 === 1,
    step: i % WALKER_STEPS,
  }),
);

/** As funções, na ordem das linhas da folha. Cada linha é uma aparência com uma função. */
export const WALKER_JOBS: readonly JobType[] = ['farm', 'lumberMill'];

/** A linha da folha de quem tem esta aparência e esta função. */
export function walkerRow(look: number, job: JobType): number {
  return look * WALKER_JOBS.length + WALKER_JOBS.indexOf(job);
}

/** A roupa de quem não está andando: a da profissão ou, sem função, nenhuma. */
export type Outfit = JobType | 'none';
export const OUTFITS: readonly Outfit[] = ['none', ...WALKER_JOBS];

/** Poses fora da caminhada: de pé na frente de casa e pendurado na mão do jogador (2 quadros). */
export const STANDING = 0;
export const HANGING: readonly number[] = [1, 2];
export const POSES = 1 + HANGING.length;

/** Onde começam as poses na folha: depois de todas as caminhadas. */
const POSES_START = LOOKS.length * WALKER_JOBS.length * WALKER_CELLS.length;
/** Quantos recortes a folha tem ao todo. */
export const WALKER_SHEET_CELLS = POSES_START + LOOKS.length * OUTFITS.length * POSES;

/** Posição, na folha, de uma pose fora da caminhada. */
export function poseIndex(look: number, outfit: Outfit, pose: number): number {
  return POSES_START + (look * OUTFITS.length + OUTFITS.indexOf(outfit)) * POSES + pose;
}
