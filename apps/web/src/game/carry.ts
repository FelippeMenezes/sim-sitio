// Regras de EXIBIÇÃO de quando o jogador leva um morador pela mão: em qual local de
// trabalho a mão está e se ele aceitaria. Funções puras. É só para pintar o tile
// de verde ou vermelho: quem decide de verdade é o servidor (applySendToWork).

import { WORKPLACES, isInsideMap, tileIndex, type Place, type Resident, type Tile } from '@sim-sitio/shared';
import { screenToTile, type ScreenPoint } from './iso';
import { roadsTo, routeFrom } from './walkers';

/**
 * Alturas testadas acima do chão, em pixels do mapa. Quem mira no telhado da
 * serraria está, no chão, apontando para o tile de trás dela.
 */
const AIM_HEIGHTS = [0, 12, 24];

/** O local de trabalho sob o ponto `at` do mapa, ou null. */
export function workplaceAt(tiles: readonly Tile[], size: number, at: ScreenPoint): Place | null {
  for (const height of AIM_HEIGHTS) {
    const { x, y } = screenToTile(at.x, at.y + height);
    const tile = isInsideMap(size, x, y) ? tiles[tileIndex(size, x, y)] : null;
    if (tile === 'farm' || tile === 'lumberMill') return { x, y };
  }
  return null;
}

/** O local em `place` receberia este morador? Precisa de vaga e de estrada até a casa. */
export function acceptsWorker(
  resident: Resident,
  place: Place,
  residents: readonly Resident[],
  tiles: readonly Tile[],
  size: number,
): boolean {
  const type = tiles[tileIndex(size, place.x, place.y)];
  if (type !== 'farm' && type !== 'lumberMill') return false;
  const others = residents.filter(({ id, work }) => id !== resident.id && work?.x === place.x && work.y === place.y);
  if (others.length >= WORKPLACES[type].slots) return false;
  return routeFrom(roadsTo(tiles, size, place), tiles, size, resident.home, place) !== null;
}
