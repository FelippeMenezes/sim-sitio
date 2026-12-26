// Moradores andando entre a casa e o trabalho, só como VISUAL: não muda
// recursos nem regras. Funções puras, sem PixiJS, para poder testar.
//
// No RollerCoaster Tycoon cada visitante "pensa" a cada passo. Aqui a rota é
// calculada uma vez, e a posição sai de uma conta com o relógio. Assim não há
// estado para guardar por pessoa, e centenas delas custam quase nada.

import { REST_TICKS, TICK_MS, WORK_TICKS, isInsideMap, tileIndex, type Tile } from '@sim-sitio/shared';

export type Point = { x: number; y: number };

/** Tiles por segundo: passo de passeio, para dar tempo de ver quem passa. */
const SPEED = 0.4;
const WORK_SECONDS = (WORK_TICKS * TICK_MS) / 1000;
const REST_SECONDS = (REST_TICKS * TICK_MS) / 1000;
/** Tempo máximo de caminhada: quem mora longe aperta o passo, para chegar em casa antes do próximo turno. */
const MAX_WALK_SECONDS = REST_SECONDS * 0.9;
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
  /** Para onde anda: 0 = +x, 1 = +y, 2 = -x, 3 = -y (na tela, em sentido horário). */
  direction: number;
  /** Voltando do trabalho? */
  returning: boolean;
  /** Tiles andados desde a porta. É o que move as pernas (veja stepAt). */
  walked: number;
}

/**
 * Passadas completas (2 passos) por tile. Um tile tem 32 pixels de largura na
 * tela e cada passada cobre 8, então o pé pisa e fica: não patina.
 */
const STRIDES_PER_TILE = 4;

/**
 * Quadro da passada (0 a 3) depois de andar `walked` tiles. Vem da DISTÂNCIA, e
 * não do relógio: quem anda mais rápido mexe as pernas mais rápido.
 *
 * `coarse` é para máquina fraca, com metade dos quadros por segundo: usa só as
 * duas poses de perna aberta (0 e 2). Com as quatro, o desenho pularia poses e
 * a pessoa pareceria tropeçar.
 */
export function stepAt(walked: number, coarse: boolean): number {
  const phase = (walked * STRIDES_PER_TILE) % 1;
  return coarse ? Math.floor(phase * 2) * 2 : Math.floor(phase * 4);
}

/**
 * Onde está uma pessoa `elapsed` segundos depois de sair de casa pela 1ª vez:
 * indo, voltando ou null (dentro de casa ou do trabalho). O turno é o mesmo do
 * servidor: sai de casa no segundo 0 e do trabalho aos 10 minutos. `pace` é o
 * jeito de cada um: 1 é o passo normal, 1.1 é 10% mais apressado.
 */
export function walkerAt(route: readonly Point[], elapsed: number, pace = 1): WalkerPose | null {
  if (elapsed < 0) return null;
  // Os trechos das pontas têm meio tile; os do meio, um tile.
  const length = route.length - 2;
  const walk = Math.min(length / (SPEED * pace), MAX_WALK_SECONDS);
  const t = elapsed % (WORK_SECONDS + REST_SECONDS);

  if (t < walk) return poseOn(route, (t / walk) * length, 1);
  const back = t - WORK_SECONDS;
  if (back >= 0 && back < walk) return poseOn(route, (1 - back / walk) * length, -1);
  return null;
}

/**
 * Até quando fica dentro do trabalho quem o jogador levou pela mão, em segundos
 * desde a 1ª saída de casa. Sem isto, ele sumiria da mão e reapareceria saindo de
 * casa. Quem ainda descansa espera lá dentro pelo próximo turno.
 */
export function insideUntil(elapsed: number): number {
  if (elapsed < 0) return WORK_SECONDS;
  const cycle = WORK_SECONDS + REST_SECONDS;
  const start = Math.floor(elapsed / cycle) * cycle;
  return elapsed - start < WORK_SECONDS ? start + WORK_SECONDS : start + cycle + WORK_SECONDS;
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
  const dx = (b.x - a.x) * direction;
  const dy = (b.y - a.y) * direction;
  return {
    x: a.x + (b.x - a.x) * k + lane,
    y: a.y + (b.y - a.y) * k - lane,
    direction: dx > 0 ? 0 : dy > 0 ? 1 : dx < 0 ? 2 : 3,
    returning: direction < 0,
    walked: direction > 0 ? distance : route.length - 2 - distance,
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
