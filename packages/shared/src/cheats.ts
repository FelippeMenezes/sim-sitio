// Atalhos para testar o jogo sem esperar: a árvore mais próxima de cada quina
// do mapa dá um presente ao ser clicada. O navegador usa isto só para saber
// quando pedir; quem confere e entrega é o servidor.

import { MAP_SIZE, tileIndex, type Resources } from './city';
import { terrainAt } from './terrain';

/** O que uma árvore especial dá: 10 de um recurso ou 1 morador. */
export type Cheat = keyof Resources | 'resident';

export const CHEAT_AMOUNT = 10;

const LAST = MAP_SIZE - 1;
/** O presente de cada quina, como ela aparece na tela. */
const CORNERS: readonly { x: number; y: number; cheat: Cheat }[] = [
  { x: 0, y: 0, cheat: 'gold' }, // de cima
  { x: LAST, y: 0, cheat: 'wood' }, // da direita
  { x: LAST, y: LAST, cheat: 'food' }, // de baixo
  { x: 0, y: LAST, cheat: 'resident' }, // da esquerda
];

/** O índice da árvore mais próxima de um ponto do mapa. */
function nearestTree(cx: number, cy: number): number {
  let best = -1;
  let bestDistance = Infinity;
  for (let y = 0; y < MAP_SIZE; y++) {
    for (let x = 0; x < MAP_SIZE; x++) {
      const distance = (x - cx) ** 2 + (y - cy) ** 2;
      if (distance < bestDistance && terrainAt(x, y) === 'tree') {
        best = tileIndex(MAP_SIZE, x, y);
        bestDistance = distance;
      }
    }
  }
  return best;
}

/** Calculado do mapa, e não escrito à mão: se o mapa mudar, as árvores acompanham. */
const CHEAT_TREES = new Map(CORNERS.map(({ x, y, cheat }) => [nearestTree(x, y), cheat]));

/** O presente da árvore no tile (x, y), ou null se ali não há árvore especial. */
export function cheatAt(x: number, y: number): Cheat | null {
  // A conferência do terreno também barra coordenada fora do mapa, cujo índice
  // cairia num tile de outra linha.
  if (terrainAt(x, y) !== 'tree') return null;
  return CHEAT_TREES.get(tileIndex(MAP_SIZE, x, y)) ?? null;
}
