// Desenho do mapa isométrico com PixiJS: chão, água, árvores, construções e cursor, com
// desenho sob demanda e culling para rodar em máquinas fracas.

// Apesar do nome, este módulo faz o PixiJS funcionar SEM eval: troca o código
// de shader gerado em tempo de execução por versões pré-escritas. Assim a CSP
// continua proibindo 'unsafe-eval' (veja vite.config.ts).
import 'pixi.js/unsafe-eval';
import { Application, Container, Culler, Graphics, Rectangle, Sprite, Texture, Ticker } from 'pixi.js';
import { isInsideMap, terrainAt, tileIndex, type BuildingType, type CityState, type JobType, type Resident, type Tile } from '@sim-sitio/shared';
import { WalkerLayer } from './WalkerLayer';
import { ART_FRAME, BUILDING_ART, animationFrame, tileVariant, variantNeighbors } from './buildingArt';
import { CameraController } from './CameraController';
import { CityClock } from './cityClock';
import { TILE_H, diamond, screenToTile, tileToScreen } from './iso';
import { mapAnimationFps, rendererPreference } from './performance';
import {
  TREE_FRAMES,
  distanceToWater,
  drawTree,
  drawWater,
  groundColors,
  treeTicksPerFrame,
  treeVariant,
} from './terrainArt';
import { WALKER_CELLS, WALKER_FRAME, WALKER_STEPS, drawWalker } from './walkerArt';

// Laterais do mapa. As cores do chão ficam em terrainArt.ts.
const DIRT_LEFT = 0x8a5a2b;
const DIRT_RIGHT = 0x6e4520;
const MAP_DEPTH = 18; // espessura do "bloco de terra" sob o mapa
const OUTLINE = { width: 1, color: 0x1a1a1a, alpha: 0.6 };
/** O chão é dividido em blocos de N×N tiles para pular o que está fora da tela. */
const CHUNK = 8;
/** Máximo de moradores desenhados na rua, em máquina boa e em fraca. */
const MAX_WALKERS = { normal: 300, lowEnd: 100 };

/** Uma construção ou árvore animada no mapa: o sprite, seus quadros e onde está. */
interface AnimatedTile {
  sprite: Sprite;
  frames: Texture[];
  /** Passos do relógio que cada quadro dura: 1 é o mais rápido; casa e árvore usam mais. */
  ticksPerFrame: number;
  x: number;
  y: number;
}

/** Chamado quando o jogador toca ou clica num tile. */
export type TileTapHandler = (x: number, y: number) => void;

/** Opções do renderizador. */
interface RendererOptions {
  onTileTap: TileTapHandler;
  /** Máquina fraca: resolução 1×, sem custo extra de pixels. */
  lowEnd: boolean;
}

/**
 * Desenha a cidade com PixiJS. Não sabe nada de rede nem de regras: recebe
 * estado e mudanças de tile, desenha, e avisa quando um tile é tocado.
 *
 * DESEMPENHO, pensado para computadores antigos:
 *
 * 1. Desenho sob demanda. Por padrão o PixiJS redesenha a tela a cada quadro
 *    (60 ou mais vezes por segundo), mesmo com tudo parado. Num city builder a tela fica parada a
 *    maior parte do tempo, então desligamos esse loop (`autoStart: false`) e
 *    só desenhamos quando algo muda: câmera, tile, cursor, tamanho da janela.
 *    Várias mudanças no mesmo quadro viram UM desenho (veja requestRender).
 *
 * 2. Culling. O chão é dividido em blocos de 8×8 tiles, e blocos ou
 *    construções fora da tela não são desenhados.
 *
 * 3. Canvas 2D como alternativa. Se não houver WebGL, ou se ele for emulado
 *    por software (o caso "failIfMajorPerformanceCaveat"), o PixiJS desenha
 *    com Canvas 2D, que nesse caso é mais rápido.
 *
 * 4. Animação barata. Cada construção é um Sprite com texturas geradas UMA
 *    vez por tipo (veja buildingArt.ts). Um relógio único (8 quadros/s, 4 em
 *    máquina fraca) troca a textura só das construções visíveis e pede um
 *    desenho. As árvores trocam só 2 vezes por segundo e, quando só há elas na
 *    tela, o relógio desacelera para esse ritmo. Sem nada animado na tela, o relógio não é reagendado e
 *    o jogo volta a ficar parado. Com a aba escondida, o navegador não roda
 *    o requestAnimationFrame e a corrente também para.
 *
 * Camadas, de baixo para cima:
 *   world
 *   ├── ground     (blocos de chão com grama e água, cada um um Graphics)
 *   ├── buildings  (um Sprite por construção, árvore ou morador na rua, ordenados pela profundidade)
 *   └── cursor     (o losango amarelo de seleção)
 */
export class IsoRenderer {
  private app = new Application();
  private world = new Container();
  private ground = new Container();
  private buildings = new Container({ sortableChildren: true });
  private cursor = new Graphics();
  private sprites = new Map<number, Sprite>();
  /** Cópia do mapa, para saber os vizinhos (a estrada muda de formato com eles). */
  private tiles: Tile[] = [];
  /** Quem mora e trabalha onde. Quem decide é o servidor (veja setResidents). */
  private residents: readonly Resident[] = [];
  /** Índices das construções com pelo menos 1 pessoa. Sai de `residents`. */
  private occupied = new Set<number>();
  private walkers: WalkerLayer | null = null;
  private clock = new CityClock();
  /**
   * Texturas prontas de cada tipo + variante ("road:5", "farm:0"), criadas na
   * 1ª vez que aparecem. A estrada tem até 16 variantes, mas só as usadas são
   * geradas.
   */
  private textures = new Map<string, Texture[]>();
  /** Folhas dos moradores: uma imagem só por aparência + função, e os 32 recortes dela. */
  private walkerSheets = new Map<string, { image: Texture; cells: Texture[] }>();
  /** Só o que tem mais de 1 quadro (construções e árvores): o relógio percorre só isto. */
  private animated = new Map<number, AnimatedTile>();
  private animationFps = 0;
  private animationTick = 0;
  private animationTimer: number | null = null;
  private camera: CameraController | null = null;
  private size = 0;
  private centered = false;
  private hovered: { x: number; y: number } | null = null;
  private frameRequested = false;
  private destroyed = false;
  /** Quantos quadros foram desenhados de fato (para medir em dev). */
  renderCount = 0;

  constructor(private readonly options: RendererOptions) {}

  /** 'webgl' ou 'canvas', depois do init. */
  get rendererName(): string {
    return this.app.renderer.name;
  }

  /** Cria o canvas dentro de `host`, escolhe WebGL ou Canvas 2D e liga a câmera. */
  async init(host: HTMLElement): Promise<void> {
    await this.app.init({
      resizeTo: host,
      autoStart: false, // sem loop de 60 fps: desenhamos sob demanda
      preference: rendererPreference(),
      // WebGL emulado por software é mais lento que Canvas 2D: recusa e cai
      // para o próximo da lista.
      failIfMajorPerformanceCaveat: true,
      background: 0x12141c,
      antialias: false, // bordas "duras", estilo pixel art (e mais barato)
      roundPixels: true,
      autoDensity: true,
      resolution: this.options.lowEnd ? 1 : Math.min(window.devicePixelRatio, 2),
      powerPreference: 'low-power',
      // Não usamos os eventos do PixiJS (o CameraController ouve o canvas
      // direto). Desligá-los evita trabalho repetido a cada movimento do mouse.
      eventFeatures: { move: false, globalMove: false, click: false, wheel: false },
    });
    this.app.ticker.stop();
    // O sistema de eventos do PixiJS liga um segundo relógio (Ticker.system)
    // que roda a cada quadro para checar o mouse. Sem ele, a página parada
    // não acorda o processador nenhuma vez.
    Ticker.system.autoStart = false; // não religar ao receber novo listener
    Ticker.system.stop();
    host.appendChild(this.app.canvas);
    this.animationFps = mapAnimationFps(this.options.lowEnd || this.app.renderer.name === 'canvas');

    const slow = this.options.lowEnd || this.app.renderer.name === 'canvas';
    this.walkers = new WalkerLayer(
      this.buildings,
      (look, job) => this.walkerSheet(look, job),
      {
        // "Reduzir movimento": sem relógio, ninguém anda, então ninguém aparece.
        limit: this.animationFps === 0 ? 0 : slow ? MAX_WALKERS.lowEnd : MAX_WALKERS.normal,
        coarse: slow,
      },
    );

    this.world.addChild(this.ground, this.buildings, this.cursor);
    this.app.stage.addChild(this.world);

    // A janela mudou de tamanho: o canvas foi limpo e precisa ser redesenhado.
    this.app.renderer.on('resize', this.requestRender);

    this.camera = new CameraController(this.app.canvas, this.world, {
      onChange: this.requestRender,
      onTap: (screen) => {
        const tile = this.pickTile(screen);
        if (!tile) return;
        this.highlight(tile);
        this.options.onTileTap(tile.x, tile.y);
      },
      onHover: (screen) => this.highlight(screen && this.pickTile(screen)),
    });

    this.requestRender();
  }

  /** Libera o canvas, a câmera e a memória de vídeo. */
  destroy(): void {
    this.destroyed = true;
    if (this.animationTimer !== null) window.clearTimeout(this.animationTimer);
    this.camera?.destroy();
    this.app.destroy({ removeView: true }, { children: true });
    // As texturas são compartilhadas entre sprites, então não saem junto com
    // eles: liberamos a memória de vídeo aqui.
    this.textures.forEach((frames) => frames.forEach((texture) => texture.destroy(true)));
    this.textures.clear();
    this.walkerSheets.forEach(({ image, cells }) => {
      cells.forEach((cell) => cell.destroy()); // só o recorte: a imagem é de todos
      image.destroy(true);
    });
    this.walkerSheets.clear();
  }

  /** Redesenha a cidade inteira: na entrada e a cada reconexão. */
  setCity(state: CityState): void {
    this.size = state.size;
    this.drawGround();

    this.walkers?.setResidents([], [], 0); // tira os moradores antes de limpar o resto
    this.buildings.removeChildren().forEach((child) => child.destroy());
    this.sprites.clear();
    this.animated.clear();
    this.occupied.clear();
    // O mapa inteiro primeiro: assim cada tile já enxerga todos os vizinhos
    // e não precisa redesenhar ninguém ao redor.
    this.tiles = [...state.tiles];
    this.tiles.forEach((_, index) => {
      this.placeSprite(index % state.size, Math.floor(index / state.size));
    });
    this.clock.sync(state.tick, performance.now());
    this.setResidents(state.residents);

    if (!this.centered) {
      this.centerOn(state.size / 2, state.size / 2);
      this.centered = true;
    }
    this.requestRender();
  }

  /**
   * Muda um tile só: o caminho rápido, usado quando algo é construído ou
   * demolido. As estradas vizinhas são redesenhadas também, porque uma reta
   * pode ter virado cruzamento (ou o contrário).
   */
  setTile(x: number, y: number, tile: Tile): void {
    this.tiles[tileIndex(this.size, x, y)] = tile;
    this.placeSprite(x, y);
    for (const n of variantNeighbors(x, y)) {
      if (isInsideMap(this.size, n.x, n.y) && this.tiles[tileIndex(this.size, n.x, n.y)] === 'road') {
        this.placeSprite(n.x, n.y);
      }
    }
    // Uma estrada a mais ou a menos muda as rotas; uma casa demolida, os moradores.
    this.setResidents(this.residents);
  }

  /**
   * Diz quem mora e trabalha onde. Disso saem as duas coisas que se veem: as
   * construções ocupadas (fumaça, trigo, serra ligada) e as pessoas na rua.
   */
  setResidents(residents: readonly Resident[]): void {
    const isStanding = (p: { x: number; y: number }) => {
      const tile = this.tiles[tileIndex(this.size, p.x, p.y)];
      return tile !== null && tile !== undefined && tile !== 'road';
    };
    // O aviso do tile demolido chega um instante antes do da lista nova.
    this.residents = residents
      .filter(({ home }) => isStanding(home))
      .map((r) => (r.work && !isStanding(r.work) ? { ...r, work: null } : r));

    const before = this.occupied;
    this.occupied = new Set(
      this.residents
        .flatMap(({ home, work }) => (work ? [home, work] : [home]))
        .map((p) => tileIndex(this.size, p.x, p.y)),
    );
    // Só redesenha quem mudou de estado.
    for (const index of new Set([...before, ...this.occupied])) {
      if (before.has(index) !== this.occupied.has(index)) {
        this.placeSprite(index % this.size, Math.floor(index / this.size));
      }
    }

    this.walkers?.setResidents(this.residents, this.tiles, this.size);
    this.walkers?.update(this.clock.seconds(performance.now()));
    this.requestRender();
  }

  /**
   * Recebe o tick do servidor. Se alguém está na rua, pede um desenho: com o
   * mapa parado, é isso que faz a caminhada começar.
   */
  syncClock(tick: number): void {
    const now = performance.now();
    this.clock.sync(tick, now);
    this.walkers?.update(this.clock.seconds(now));
    if (this.walkers?.hasVisible()) this.requestRender();
  }

  /**
   * (Re)cria o sprite do tile (x, y): a construção guardada em `tiles` ou, sem
   * ela, a árvore do terreno. Por isso a árvore some ao construir em cima e
   * volta ao demolir.
   */
  private placeSprite(x: number, y: number): void {
    const index = tileIndex(this.size, x, y);
    const tile = this.tiles[index];
    this.sprites.get(index)?.destroy();
    this.sprites.delete(index);
    this.animated.delete(index);

    const occupied = this.occupied.has(index);
    const frames = tile
      ? this.texturesFor(tile, tileVariant(this.tiles, this.size, x, y, occupied))
      : terrainAt(x, y) === 'tree'
        ? this.treeTextures(treeVariant(x, y))
        : null;

    if (frames) {
      const ticksPerFrame = tile ? (BUILDING_ART[tile].ticksPerFrame ?? 1) : treeTicksPerFrame(this.animationFps);
      const sprite = new Sprite(this.currentTexture({ frames, ticksPerFrame, x, y }));
      const top = tileToScreen(x, y);
      sprite.position.set(top.x + ART_FRAME.x, top.y + TILE_H / 2 + ART_FRAME.y);
      sprite.zIndex = x + y; // quem está mais "para baixo" na tela fica por cima
      sprite.cullable = true;
      this.buildings.addChild(sprite);
      this.sprites.set(index, sprite);
      if (frames.length > 1) this.animated.set(index, { sprite, frames, ticksPerFrame, x, y });
    }
    this.requestRender();
  }

  /** A textura que uma construção ou árvore mostra no passo atual do relógio. */
  private currentTexture({ frames, ticksPerFrame, x, y }: Omit<AnimatedTile, 'sprite'>): Texture | undefined {
    const step = Math.floor(this.animationTick / ticksPerFrame);
    return frames[animationFrame(step, x, y, frames.length)];
  }

  /** Os quadros de uma construção nesta variante. */
  private texturesFor(type: BuildingType, variant: number): Texture[] {
    const art = BUILDING_ART[type];
    return this.cachedTextures(`${type}:${variant}`, art.frames(variant), (g, frame) => art.draw(g, frame, variant));
  }

  /**
   * Os 32 recortes de um morador (4 direções × ida e volta × 4 passos). Ficam
   * todos numa imagem só, a "folha de sprites" dos jogos dos anos 90: a placa de
   * vídeo desenha a multidão sem ficar trocando de imagem.
   */
  private walkerSheet(look: number, job: JobType): Texture[] {
    const key = `${look}:${job}`;
    const cached = this.walkerSheets.get(key);
    if (cached) return cached.cells;

    const { x, y, width, height } = WALKER_FRAME;
    const columns = WALKER_STEPS * 2;
    const corners = WALKER_CELLS.map((_, i) => ({ x: (i % columns) * width, y: Math.floor(i / columns) * height }));
    const page = new Container();
    WALKER_CELLS.forEach((cell, i) => {
      const g = new Graphics();
      drawWalker(g, cell, look, job);
      g.position.set(corners[i]!.x - x, corners[i]!.y - y);
      page.addChild(g);
    });
    const image = this.app.renderer.generateTexture({
      target: page,
      frame: new Rectangle(0, 0, columns * width, (WALKER_CELLS.length / columns) * height),
      resolution: this.app.renderer.resolution,
      antialias: false,
      textureSourceOptions: { scaleMode: 'nearest' },
    });
    page.destroy({ children: true });
    const cells = corners.map(
      (corner) => new Texture({ source: image.source, frame: new Rectangle(corner.x, corner.y, width, height) }),
    );
    this.walkerSheets.set(key, { image, cells });
    return cells;
  }

  /** Os quadros de uma árvore balançando ao vento. */
  private treeTextures(variant: number): Texture[] {
    return this.cachedTextures(`tree:${variant}`, TREE_FRAMES, (g, frame) => drawTree(g, frame, variant));
  }

  /**
   * Gera os quadros na 1ª vez que `key` aparece e depois devolve os guardados.
   * Desenhar formas (Graphics) custa caro; copiar uma textura pronta é barato,
   * e sprites com a mesma textura são desenhados juntos pelo WebGL.
   */
  private cachedTextures(
    key: string,
    count: number,
    draw: (g: Graphics, frame: number) => void,
  ): Texture[] {
    const cached = this.textures.get(key);
    if (cached) return cached;
    const frame = new Rectangle(ART_FRAME.x, ART_FRAME.y, ART_FRAME.width, ART_FRAME.height);
    const frames: Texture[] = [];
    for (let i = 0; i < count; i++) {
      const g = new Graphics();
      draw(g, i);
      frames.push(
        this.app.renderer.generateTexture({
          target: g,
          frame,
          resolution: this.app.renderer.resolution,
          antialias: false,
          // Ao dar zoom, os pixels ficam "quadrados" (pixel art), sem borrar.
          textureSourceOptions: { scaleMode: 'nearest' },
        }),
      );
      g.destroy();
    }
    this.textures.set(key, frames);
    return frames;
  }

  /**
   * Agenda o próximo quadro de animação, se ainda não houver um agendado.
   * É um setTimeout de uma vez só, não um setInterval: quem decide se a
   * corrente continua é o próximo desenho (veja requestRender).
   * `ticks` é quantos passos esperar: ninguém visível muda antes disso, então
   * acordar o processador no meio do caminho seria desperdício.
   */
  private scheduleAnimation(ticks: number): void {
    if (this.animationTimer !== null || this.animationFps === 0 || this.destroyed) return;
    this.animationTimer = window.setTimeout(() => this.advanceAnimation(ticks), (1000 * ticks) / this.animationFps);
  }

  /** Avança o relógio: troca a textura do que está visível e pede desenho. */
  private advanceAnimation(ticks: number): void {
    this.animationTimer = null;
    this.animationTick += ticks;
    for (const tile of this.animated.values()) {
      if (tile.sprite.culled) continue; // fora da tela: nem troca
      const texture = this.currentTexture(tile);
      if (texture) tile.sprite.texture = texture;
    }
    this.walkers?.update(this.clock.seconds(performance.now()));
    this.requestRender();
  }

  /**
   * Daqui a quantos passos algo visível muda de quadro (depois do último
   * culling). Vale o mais rápido da tela; null se nada na tela se mexe.
   */
  private ticksToNextFrame(): number | null {
    if (this.walkers?.hasVisible()) return 1;
    let ticks: number | null = null;
    for (const tile of this.animated.values()) {
      if (tile.sprite.culled) continue;
      if (tile.ticksPerFrame === 1) return 1; // não há nada mais rápido
      ticks = Math.min(ticks ?? Infinity, tile.ticksPerFrame);
    }
    return ticks;
  }

  /**
   * Agenda UM desenho para o próximo quadro. Chamar 50 vezes no mesmo quadro
   * (ex.: arrastar o mapa gera muitos eventos) continua custando um desenho só.
   */
  private requestRender = (): void => {
    if (this.frameRequested || this.destroyed) return;
    this.frameRequested = true;
    requestAnimationFrame(() => {
      this.frameRequested = false;
      if (this.destroyed) return;
      // `false` = recalcula as posições AGORA. O padrão (true) usa as do
      // último desenho: com loop contínuo o erro dura um quadro e ninguém vê,
      // mas no desenho sob demanda esse quadro errado fica parado na tela.
      Culler.shared.cull(this.app.stage, this.app.renderer.screen, false);
      this.app.render();
      this.renderCount++;
      // A corrente da animação: desenho → agenda próximo quadro → desenho...
      // Sem nada animado visível, ela para aqui sozinha.
      const ticks = this.ticksToNextFrame();
      if (ticks !== null) this.scheduleAnimation(ticks);
    });
  };

  /** Centraliza a câmera no tile (x, y). */
  private centerOn(x: number, y: number): void {
    const p = tileToScreen(x, y);
    this.world.position.set(
      this.app.screen.width / 2 - p.x * this.world.scale.x,
      this.app.screen.height / 2 - p.y * this.world.scale.y,
    );
  }

  /** Descobre qual tile está sob um ponto da tela, ou null se for fora do mapa. */
  private pickTile(screen: { x: number; y: number }): { x: number; y: number } | null {
    const local = this.world.toLocal(screen);
    const tile = screenToTile(local.x, local.y);
    const inside = tile.x >= 0 && tile.y >= 0 && tile.x < this.size && tile.y < this.size;
    return inside ? tile : null;
  }

  /** Desenha o losango amarelo no tile indicado (ou apaga, se null). */
  private highlight(tile: { x: number; y: number } | null): void {
    // O mouse gera dezenas de eventos por segundo. Só redesenha se mudou de tile.
    if (tile?.x === this.hovered?.x && tile?.y === this.hovered?.y) return;
    this.hovered = tile;
    this.cursor.clear();
    if (tile) {
      const top = tileToScreen(tile.x, tile.y);
      this.cursor.poly(diamond(top.x, top.y + TILE_H / 2)).stroke({ width: 2, color: 0xffe14d });
    }
    this.requestRender();
  }

  /** Recria o chão em blocos de 8×8 tiles, mais as laterais de terra do mapa. */
  private drawGround(): void {
    this.ground.removeChildren().forEach((child) => child.destroy());
    const n = this.size;

    // Laterais de terra do mapa, como um bloco flutuando.
    const edges = new Graphics();
    const left = tileToScreen(0, n);
    const bottom = tileToScreen(n, n);
    const right = tileToScreen(n, 0);
    edges
      .poly([left.x, left.y, bottom.x, bottom.y, bottom.x, bottom.y + MAP_DEPTH, left.x, left.y + MAP_DEPTH])
      .fill(DIRT_LEFT)
      .stroke(OUTLINE);
    edges
      .poly([bottom.x, bottom.y, right.x, right.y, right.x, right.y + MAP_DEPTH, bottom.x, bottom.y + MAP_DEPTH])
      .fill(DIRT_RIGHT)
      .stroke(OUTLINE);
    edges.cullable = true;
    this.ground.addChild(edges);

    for (let cy = 0; cy < n; cy += CHUNK) {
      for (let cx = 0; cx < n; cx += CHUNK) {
        const chunk = new Graphics();
        for (let y = cy; y < Math.min(cy + CHUNK, n); y++) {
          for (let x = cx; x < Math.min(cx + CHUNK, n); x++) {
            if (terrainAt(x, y) === 'water') {
              drawWater(chunk, x, y, n);
              continue;
            }
            const top = tileToScreen(x, y);
            const { tones, edge } = groundColors(distanceToWater(x, y));
            chunk
              .poly(diamond(top.x, top.y + TILE_H / 2))
              .fill(tones[(x + y) % 2]!)
              .stroke({ width: 1, color: edge, alpha: 0.5 });
          }
        }
        chunk.cullable = true;
        this.ground.addChild(chunk);
      }
    }
  }
}
