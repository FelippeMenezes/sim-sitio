// Moradores andando entre a casa e o trabalho, só como VISUAL: não muda
// recursos nem regras. Funções puras, sem PixiJS, para poder testar.
//
// No RollerCoaster Tycoon cada visitante "pensa" a cada passo. Aqui a rota é
// calculada uma vez, e a posição sai de uma conta com o relógio. Assim não há
// estado para guardar por pessoa, e centenas delas custam quase nada.

import { isInsideMap, tileIndex, type Tile } from '@sim-sitio/shared';

export type Point = { x: number; y: number };

/** Um morador: onde mora e onde trabalha (null = sem emprego). */
export interface Resident {
  home: Point;
  work: Point | null;
}

/** Tiles por segundo: passo de quem vai trabalhar, sem correr. */
const SPEED = 0.8;
/** Quanto tempo a pessoa some dentro do trabalho e de casa, em segundos. */
const WORK_SECONDS = 14;
const HOME_SECONDS = 8;
/** Quanto cada um anda à direita do meio da rua, para ida e volta não colidirem. */
const LANE = 0.08;

const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

/** Os tiles de estrada encostados em `p`. */
function roadsAround(tiles: readonly Tile[], size: number, p: Point): Point[] {
  return SIDES.map(([dx, dy]) => ({ x: p.x + dx, y: p.y + dy })).filter(
    (n) => isInsideMap(size, n.x, n.y) && tiles[tileIndex(size, n.x, n.y)] === 'road',
  );
}

/**
 * Mapa de caminhos até `work`: para cada estrada alcançável, qual é a próxima
 * (ou ela mesma, se já encosta no trabalho). É uma busca em largura que parte
 * do trabalho, então UMA busca serve para todos os colegas, morem onde morarem.
 */
export function roadsTo(tiles: readonly Tile[], size: number, work: Point): Map<number, Point> {
  const next = new Map<number, Point>();
  const queue = roadsAround(tiles, size, work);
  for (const road of queue) next.set(tileIndex(size, road.x, road.y), road);
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i]!;
    for (const road of roadsAround(tiles, size, current)) {
      const index = tileIndex(size, road.x, road.y);
      if (next.has(index)) continue;
      next.set(index, current);
      queue.push(road);
    }
  }
  return next;
}

/**
 * A rota mais curta de `home` a `work`, só por estrada. Começa e termina na
 * calçada (a divisa entre o prédio e a rua), para ninguém andar por cima do
 * telhado. Null se não há estrada ligando os dois.
 */
export function routeFrom(
  roads: ReadonlyMap<number, Point>,
  tiles: readonly Tile[],
  size: number,
  home: Point,
  work: Point,
): Point[] | null {
  let best: Point[] | null = null;
  for (const door of roadsAround(tiles, size, home)) {
    if (!roads.has(tileIndex(size, door.x, door.y))) continue;
    const path = [door];
    for (let at = door; ; ) {
      const next = roads.get(tileIndex(size, at.x, at.y))!;
      if (next.x === at.x && next.y === at.y) break;
      path.push(next);
      at = next;
    }
    if (!best || path.length < best.length) best = path;
  }
  if (!best) return null;
  const between = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  return [between(home, best[0]!), ...best, between(best.at(-1)!, work)];
}

/** Uma pessoa visível na rua. */
export interface WalkerPose extends Point {
  /** Anda para o alto da tela (vemos as costas)? */
  away: boolean;
}

/**
 * Onde está uma pessoa no instante `seconds`: indo, voltando ou null (dentro de
 * casa ou do trabalho). `seed` desencontra os moradores, para não saírem todos
 * juntos como um desfile.
 */
export function walkerAt(route: readonly Point[], seconds: number, seed: number): WalkerPose | null {
  // Os trechos das pontas têm meio tile; os do meio, um tile.
  const length = route.length - 2;
  const walk = length / SPEED;
  const cycle = walk * 2 + WORK_SECONDS + HOME_SECONDS;
  // 0.618 (razão áurea) espalha bem qualquer quantidade de gente pelo ciclo.
  const t = (seconds + ((seed * 0.618034) % 1) * cycle) % cycle;

  if (t < walk) return poseOn(route, t * SPEED, 1);
  const back = t - walk - WORK_SECONDS;
  if (back >= 0 && back < walk) return poseOn(route, length - back * SPEED, -1);
  return null;
}

/** O ponto a `distance` tiles do começo da rota, na faixa da mão de quem vai (1) ou volta (-1). */
function poseOn(route: readonly Point[], distance: number, direction: 1 | -1): WalkerPose {
  // +0,5 porque o 1º trecho tem só meio tile: distância 0,5 é o centro da 1ª estrada.
  const along = distance < 0.5 ? distance * 2 : distance + 0.5;
  const segment = Math.min(Math.floor(along), route.length - 2);
  const isLast = segment === route.length - 2;
  const k = Math.min(1, (along - segment) * (isLast && segment > 0 ? 2 : 1));
  const a = route[segment]!;
  const b = route[segment + 1]!;
  const lane = LANE * direction;
  return {
    x: a.x + (b.x - a.x) * k + lane,
    y: a.y + (b.y - a.y) * k - lane,
    away: (b.x - a.x + b.y - a.y) * direction < 0,
  };
}

/**
 * No máximo `limit` itens, espalhados pela lista toda. Pegar só os primeiros
 * deixaria gente andando num canto do mapa e o resto da vila deserto.
 */
export function spread<T>(items: readonly T[], limit: number): T[] {
  if (items.length <= limit) return [...items];
  return Array.from({ length: limit }, (_, i) => items[Math.floor((i * items.length) / limit)]!);
}

/**
 * Moradores de mentira para o modo `?ocupado`, enquanto a regra não existe no
 * servidor: 5 por casa, até 10 por trabalho, na ordem do mapa.
 */
export function previewResidents(tiles: readonly Tile[], size: number): Resident[] {
  const at = (index: number): Point => ({ x: index % size, y: Math.floor(index / size) });
  const jobs: Point[] = [];
  const homes: Point[] = [];
  tiles.forEach((tile, index) => {
    if (tile === 'house') for (let i = 0; i < 5; i++) homes.push(at(index));
  });
  // Uma vaga de cada trabalho por rodada, para todos terem gente.
  for (let round = 0; round < 10; round++) {
    tiles.forEach((tile, index) => {
      if (tile === 'farm' || tile === 'lumberMill') jobs.push(at(index));
    });
  }
  return homes.map((home, i) => ({ home, work: jobs[i] ?? null }));
}
