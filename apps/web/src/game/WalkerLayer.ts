// Os sprites dos moradores na rua. Junta a conta de "onde cada um está"
// (walkers.ts) com as texturas (walkerArt.ts) e põe o resultado no mapa.

import { Sprite, type Container, type Texture } from 'pixi.js';
import { TICK_MS, type Resident, type Tile } from '@sim-sitio/shared';
import { TILE_H, tileToScreen } from './iso';
import { SHIRTS, WALKER_FRAME, WALKER_STEPS } from './walkerArt';
import { roadsTo, routeFrom, spread, walkerAt, type Point } from './walkers';

/** Fornece os 2 passos de um morador. O IsoRenderer desenha uma vez e guarda. */
type WalkerTextures = (shirt: number, away: boolean) => Texture[];

interface Walker {
  sprite: Sprite;
  route: Point[];
  id: number;
  /** Segundo da cidade em que sai de casa pela 1ª vez. */
  leavesAt: number;
}

/**
 * Mantém um sprite por morador que tem caminho até o trabalho. Fica no mesmo
 * container das construções, para passar atrás dos prédios da frente.
 */
export class WalkerLayer {
  private walkers: Walker[] = [];

  /** `limit` é o máximo de pessoas desenhadas. O resto da vila existe, mas não aparece. */
  constructor(
    private readonly parent: Container,
    private readonly textures: WalkerTextures,
    private readonly limit: number,
  ) {}

  /** Refaz as rotas: quando mudam os moradores ou o mapa. */
  setResidents(residents: readonly Resident[], tiles: readonly Tile[], size: number): void {
    this.walkers.forEach(({ sprite }) => sprite.destroy());
    this.walkers = [];
    // Uma busca por local de trabalho, compartilhada pelos colegas.
    const roadsByWork = new Map<string, ReturnType<typeof roadsTo>>();
    const employed = residents.filter(({ work }) => work !== null);
    spread(employed, this.limit).forEach(({ id, home, work, shiftStart }) => {
      if (!work) return;
      const key = `${work.x},${work.y}`;
      let roads = roadsByWork.get(key);
      if (!roads) roadsByWork.set(key, (roads = roadsTo(tiles, size, work)));
      const route = routeFrom(roads, tiles, size, home, work);
      if (!route) return;
      const sprite = new Sprite();
      sprite.cullable = true;
      sprite.visible = false;
      this.parent.addChild(sprite);
      // Um atraso pequeno por pessoa: sem ele, quem recebe a função junto anda
      // empilhado. É só visual, o turno do servidor não muda.
      const delay = (id % 10) * 0.8;
      this.walkers.push({ sprite, route, id, leavesAt: (shiftStart * TICK_MS) / 1000 + delay });
    });
  }

  /** Põe cada morador onde ele está no segundo `seconds` da cidade. */
  update(seconds: number): void {
    const step = Math.floor(seconds * 4) % WALKER_STEPS;
    for (const { sprite, route, id, leavesAt } of this.walkers) {
      const pose = walkerAt(route, seconds - leavesAt);
      sprite.visible = pose !== null;
      if (!pose) continue;
      const at = tileToScreen(pose.x, pose.y);
      sprite.position.set(Math.round(at.x) + WALKER_FRAME.x, Math.round(at.y) + TILE_H / 2 + WALKER_FRAME.y);
      // Acima da estrada em que pisa e da próxima, atrás do prédio mais à frente.
      sprite.zIndex = Math.ceil(pose.x + pose.y) + 0.5;
      const texture = this.textures(SHIRTS[id % SHIRTS.length]!, pose.away)[(step + id) % WALKER_STEPS];
      if (texture) sprite.texture = texture;
    }
  }

  /** Há alguém na rua dentro da tela? */
  hasVisible(): boolean {
    return this.walkers.some(({ sprite }) => sprite.visible && !sprite.culled);
  }
}
