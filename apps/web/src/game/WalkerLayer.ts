// Os sprites dos moradores à vista: quem anda na rua e quem espera na frente de
// casa. Junta a conta de "onde cada um está" (walkers.ts) com as texturas
// (spriteSheets.ts) e põe o resultado no mapa.

import { Sprite, type Container, type Texture } from 'pixi.js';
import { TICK_MS, type Resident, type Tile } from '@sim-sitio/shared';
import { TILE_H, tileToScreen, type ScreenPoint } from './iso';
import type { SpriteSheets } from './spriteSheets';
import { STANDING, WALKER_FRAME, cellIndex, lookOf } from './walkerArt';
import { insideUntil, roadsTo, routeFrom, spread, stepAt, walkerAt, type Point } from './walkers';

interface WalkerOptions {
  /** Máximo de pessoas desenhadas em cada grupo. O resto da vila existe, mas não aparece. */
  limit: number;
  /** Máquina fraca: passada de 2 quadros (veja stepAt). */
  coarse: boolean;
  /** "Reduzir movimento": ninguém anda, só aparece quem está parado. */
  still: boolean;
}

/** Quem está na rua, indo ou voltando. */
interface Walker {
  id: number;
  sprite: Sprite;
  route: Point[];
  /** Os recortes desta pessoa, na ordem de `cellIndex`. */
  sheet: readonly Texture[];
  /** Passo mais lento ou mais apressado, fixo por pessoa. */
  pace: number;
  /** Segundo da cidade em que sai de casa pela 1ª vez. */
  leavesAt: number;
}

/** Onde cada um espera na frente de casa, em tiles a partir do centro do lote: lado a lado, na calçada. */
const WAITING_SPOT = { x: -0.42, y: 0.43, step: 0.21 };
/** Do pé ao meio do corpo, em pixels do mapa. */
const BODY_CENTER = 8;

/**
 * Mantém um sprite por morador à vista. Ficam no mesmo container das
 * construções, para passar atrás dos prédios da frente. Quem espera em casa
 * não se mexe, então não acorda o relógio de animação.
 */
export class WalkerLayer {
  private walkers: Walker[] = [];
  private waiting: { id: number; sprite: Sprite }[] = [];
  /** Quem está na mão do jogador: some do lugar dele. */
  private heldId: number | null = null;
  /** Quem foi levado pela mão, e até que segundo da cidade fica dentro. Vale só para aquele emprego (`leavesAt`). */
  private delivered = new Map<number, { leavesAt: number; until: number }>();

  constructor(
    private readonly parent: Container,
    private readonly sheets: SpriteSheets,
    private readonly options: WalkerOptions,
  ) {}

  /** Refaz sprites e rotas: quando mudam os moradores ou o mapa. */
  setResidents(residents: readonly Resident[], tiles: readonly Tile[], size: number): void {
    for (const { sprite } of [...this.walkers, ...this.waiting]) sprite.destroy();
    this.walkers = [];
    this.waiting = [];

    // O lugar na calçada vem da ordem entre TODOS da casa: assim, quem fica não
    // muda de posição quando o vizinho arruma emprego.
    const housemates = new Map<string, number>();
    const idle: { resident: Resident; spot: number }[] = [];
    for (const resident of residents) {
      const key = `${resident.home.x},${resident.home.y}`;
      const spot = housemates.get(key) ?? 0;
      housemates.set(key, spot + 1);
      if (!resident.work) idle.push({ resident, spot });
    }
    for (const { resident, spot } of spread(idle, this.options.limit)) {
      const { id, home, job } = resident;
      const sprite = this.addSprite();
      sprite.texture = this.sheets.pose(lookOf(id), job ?? 'none', STANDING) ?? sprite.texture;
      placeAt(sprite, { x: home.x + WAITING_SPOT.x + spot * WAITING_SPOT.step, y: home.y + WAITING_SPOT.y });
      sprite.zIndex = home.x + home.y + 0.5; // na frente da própria casa, atrás do prédio seguinte
      sprite.visible = id !== this.heldId;
      this.waiting.push({ id, sprite });
    }

    if (this.options.still) return;
    // Uma busca por local de trabalho, compartilhada pelos colegas.
    const roadsByWork = new Map<string, ReturnType<typeof roadsTo>>();
    const employed = residents.filter(({ work }) => work !== null);
    spread(employed, this.options.limit).forEach(({ id, home, job, work, shiftStart }) => {
      if (!work || !job) return;
      const key = `${work.x},${work.y}`;
      let roads = roadsByWork.get(key);
      if (!roads) roadsByWork.set(key, (roads = roadsTo(tiles, size, work)));
      const route = routeFrom(roads, tiles, size, home, work);
      if (!route) return;
      const sprite = this.addSprite();
      sprite.visible = false;
      // Um atraso pequeno por pessoa: sem ele, quem recebe a função junto anda
      // empilhado. É só visual, o turno do servidor não muda.
      const delay = (id % 10) * 0.8;
      this.walkers.push({
        id,
        sprite,
        route,
        sheet: this.sheets.walker(lookOf(id), job),
        // De 0,9 a 1,1: um grupo que sai junto vai se espalhando pela rua.
        pace: 0.9 + ((id * 3) % 5) * 0.05,
        leavesAt: (shiftStart * TICK_MS) / 1000 + delay,
      });
    });
  }

  /** Põe cada morador onde ele está no segundo `seconds` da cidade. */
  update(seconds: number): void {
    for (const { id, sprite, route, sheet, pace, leavesAt } of this.walkers) {
      const delivery = this.delivered.get(id);
      const inside = delivery?.leavesAt === leavesAt && seconds < delivery.until;
      const pose = inside || id === this.heldId ? null : walkerAt(route, seconds - leavesAt, pace);
      sprite.visible = pose !== null;
      if (!pose) continue;
      placeAt(sprite, pose);
      // Acima da estrada em que pisa e da próxima, atrás do prédio mais à frente.
      sprite.zIndex = Math.ceil(pose.x + pose.y) + 0.5;
      const step = stepAt(pose.walked, this.options.coarse);
      const texture = sheet[cellIndex({ direction: pose.direction, step, returning: pose.returning })];
      if (texture) sprite.texture = texture;
    }
  }

  /** Há alguém andando na rua dentro da tela? Quem espera em casa não conta: está parado. */
  hasVisible(): boolean {
    return this.walkers.some(({ sprite }) => sprite.visible && !sprite.culled);
  }

  /** O morador à vista mais perto de `at`, a até `reach` pixels do mapa. Null se não há ninguém. */
  residentAt(at: ScreenPoint, reach: number): number | null {
    let best: number | null = null;
    let nearest = Infinity;
    for (const { id, sprite } of [...this.walkers, ...this.waiting]) {
      if (!sprite.visible) continue;
      const dx = at.x - (sprite.x - WALKER_FRAME.x);
      const dy = at.y - (sprite.y - WALKER_FRAME.y - BODY_CENTER);
      const distance = Math.hypot(dx, dy);
      if (distance > reach || distance >= nearest) continue;
      nearest = distance;
      best = id;
    }
    return best;
  }

  /** O jogador pegou (id) ou largou (null) alguém. */
  hold(id: number | null): void {
    this.heldId = id;
    for (const person of this.waiting) person.sprite.visible = person.id !== id;
    // Na hora, sem esperar o próximo passo do relógio: senão, a pessoa apareceria duplicada.
    for (const walker of this.walkers) if (walker.id === id) walker.sprite.visible = false;
  }

  /** O morador `id` foi deixado no trabalho: fica lá dentro até o turno acabar. */
  deliver(id: number, seconds: number): void {
    const walker = this.walkers.find((w) => w.id === id);
    if (!walker) return;
    const { leavesAt } = walker;
    this.delivered.set(id, { leavesAt, until: leavesAt + insideUntil(seconds - leavesAt) });
  }

  /** Um sprite novo no mapa. */
  private addSprite(): Sprite {
    const sprite = new Sprite();
    sprite.cullable = true;
    this.parent.addChild(sprite);
    return sprite;
  }
}

/** Põe os pés do sprite no ponto (x, y) do mapa, em tiles. */
function placeAt(sprite: Sprite, { x, y }: Point): void {
  const at = tileToScreen(x, y);
  sprite.position.set(Math.round(at.x) + WALKER_FRAME.x, Math.round(at.y) + TILE_H / 2 + WALKER_FRAME.y);
}
