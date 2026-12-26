// O "mapa" das folhas de sprites (src/assets): onde fica cada construção, árvore
// e morador. É usado dos dois lados: por quem gera as imagens (apps/web/art) e
// pelo jogo, que as recorta. Só dados e contas, sem PixiJS nem tela.

import type { BuildingType } from '@sim-sitio/shared';

/** Pixels da folha por pixel do jogo: 2 mantém a nitidez no zoom e no celular. */
export const ATLAS_ZOOM = 2;

/** Uma área retangular, em pixels do jogo. */
export interface Area {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Retângulo comum a construções e árvores, relativo ao CENTRO do losango do
 * tile. Fixo de propósito: se cada quadro tivesse o próprio tamanho, a
 * construção "pularia" na tela ao trocar de quadro. Sobra à direita, para a sombra.
 */
export const ART_FRAME: Area = { x: -36, y: -56, width: 80, height: 76 };

/** Quantos desenhos de árvore existem. */
export const TREE_VARIANTS = 5;

/** O que tem foto na folha. A estrada não: ela continua desenhada em código. */
export type SpriteName = `${Exclude<BuildingType, 'road'>}:${'empty' | 'occupied'}` | `tree:${number}`;

/** As animações, na ordem da folha, e quantos quadros cada uma tem. */
export const STRIPS: readonly { name: SpriteName; frames: number }[] = [
  { name: 'house:occupied', frames: 8 },
  { name: 'lumberMill:occupied', frames: 8 },
  { name: 'farm:occupied', frames: 4 },
  { name: 'house:empty', frames: 1 },
  { name: 'farm:empty', frames: 1 },
  { name: 'lumberMill:empty', frames: 1 },
  ...Array.from({ length: TREE_VARIANTS }, (_, i) => ({ name: `tree:${i}` as const, frames: 1 })),
];

/** Quantos recortes há por linha na folha das construções. */
export const BUILDING_COLUMNS = 8;

/** Quantos quadros a animação `name` tem. */
export function stripFrames(name: SpriteName): number {
  return STRIPS.find((strip) => strip.name === name)?.frames ?? 0;
}

/** Posição do 1º quadro de `name` na fila de recortes. */
export function stripStart(name: SpriteName): number {
  const index = STRIPS.findIndex((strip) => strip.name === name);
  return STRIPS.slice(0, index).reduce((sum, { frames }) => sum + frames, 0);
}

/** Onde fica o recorte `index` numa folha com `columns` recortes por linha. */
export function cellArea(index: number, columns: number, { width, height }: Area): Area {
  return { x: (index % columns) * width, y: Math.floor(index / columns) * height, width, height };
}
