// Os sprites dos moradores na rua. Junta a conta de "onde cada um está"
// (walkers.ts) com as texturas (walkerArt.ts) e põe o resultado no mapa.

import { Sprite, type Container, type Texture } from 'pixi.js';
import type { Tile } from '@sim-sitio/shared';
import { TILE_H, tileToScreen } from './iso';
import { SHIRTS, WALKER_FRAME, WALKER_STEPS } from './walkerArt';
import { roadsTo, routeFrom, spread, walkerAt, type Point, type Resident } from './walkers';

/** Fornece os 2 passos de um morador. O IsoRenderer desenha uma vez e guarda. */
type WalkerTextures = (shirt: number, away: boolean) => Texture[];

interface Walker {
  sprite: Sprite;
  route: Point[];
  seed: number;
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
    spread(employed, this.limit).forEach(({ home, work }, seed) => {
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
      this.walkers.push({ sprite, route, seed });
    });
  }

  /** Põe cada morador onde ele está no instante `seconds`. */
  update(seconds: number): void {
    const step = Math.floor(seconds * 4) % WALKER_STEPS;
    for (const { sprite, route, seed } of this.walkers) {
      const pose = walkerAt(route, seconds, seed);
      sprite.visible = pose !== null;
      if (!pose) continue;
      const at = tileToScreen(pose.x, pose.y);
      sprite.position.set(Math.round(at.x) + WALKER_FRAME.x, Math.round(at.y) + TILE_H / 2 + WALKER_FRAME.y);
      // Acima da estrada em que pisa e da próxima, atrás do prédio mais à frente.
      sprite.zIndex = Math.ceil(pose.x + pose.y) + 0.5;
      const texture = this.textures(SHIRTS[seed % SHIRTS.length]!, pose.away)[(step + seed) % WALKER_STEPS];
      if (texture) sprite.texture = texture;
    }
  }

  /** Há alguém na rua dentro da tela? */
  hasVisible(): boolean {
    return this.walkers.some(({ sprite }) => sprite.visible && !sprite.culled);
  }
}
