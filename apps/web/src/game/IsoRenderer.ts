// Desenho do mapa isométrico com PixiJS: chão, água, árvores, construções e cursor, com
// desenho sob demanda e culling para rodar em máquinas fracas.

// Apesar do nome, este módulo faz o PixiJS funcionar SEM eval: troca o código
// de shader gerado em tempo de execução por versões pré-escritas. Assim a CSP
// continua proibindo 'unsafe-eval' (veja vite.config.ts).
import 'pixi.js/unsafe-eval';
import { Application, Container, Culler, Graphics, Rectangle, Sprite, Texture, Ticker } from 'pixi.js';
import { isInsideMap, terrainAt, tileIndex, treeKindAt, type CityState, type Place, type Resident, type Tile } from '@sim-sitio/shared';
import { WalkerLayer } from './WalkerLayer';
import { animationFrame, buildingSprite, ticksPerFrame, tileVariant, variantNeighbors } from './buildingArt';
import { CameraController } from './CameraController';
import { acceptsWorker, workplaceAt } from './carry';
import { CityClock } from './cityClock';
import { TILE_H, diamond, screenToTile, tileToScreen } from './iso';
import { mapAnimationFps, rendererPreference } from './performance';
import { drawRoad } from './roadArt';
import { ART_FRAME, type SpriteName } from './spriteAtlas';
import { loadSpriteSheets, type SpriteSheets } from './spriteSheets';
import { drawWater, groundColors, treeVariant } from './terrainArt';
import { HANGING, WALKER_FRAME, lookOf } from './walkerArt';

// Laterais do mapa. As cores do chão ficam em terrainArt.ts.
const DIRT_LEFT = 0x8a5a2b;
const DIRT_RIGHT = 0x6e4520;
const MAP_DEPTH = 18; // espessura do "bloco de terra" sob o mapa
const OUTLINE = { width: 1, color: 0x1a1a1a, alpha: 0.6 };
/** O chão é dividido em blocos de N×N tiles para pular o que está fora da tela. */
const CHUNK = 8;
/** Máximo de moradores desenhados na rua, em máquina boa e em fraca. */
const MAX_WALKERS = { normal: 300, lowEnd: 100 };

/** Cores do losango de seleção: comum, local que aceita o morador e local que não aceita. */
const CURSOR = { normal: 0xffe14d, accepts: 0x6dff7a, refuses: 0xff5a4d };
/** Distância até a pessoa que ainda conta como pegar nela, em pixels da tela. O dedo é menos preciso. */
const GRAB_REACH = { mouse: 12, touch: 22 };
/** No toque, o morador fica acima do dedo: embaixo dele, ninguém veria onde vai soltar. */
const TOUCH_LIFT = 48;
/** Do pé ao topo da cabeça, em pixels do mapa: a mão segura por cima. */
const PERSON_HEIGHT = 14;
/** Levando alguém até a beirada da tela, o mapa anda: faixa (px) e velocidade (px/s). */
const EDGE = { size: 48, speed: 420 };

/** O morador que está na mão do jogador. */
interface Carried {
  resident: Resident;
  sprite: Sprite;
  touch: boolean;
  /** O ponteiro, em pixels da tela. */
  pointer: { x: number; y: number };
  /** Quanto a mão já andou: é o que faz as pernas balançarem. */
  travelled: number;
  /** Local de trabalho sob a mão, se houver. */
  target: Place | null;
}

/** Uma construção animada no mapa: o sprite, seus quadros e onde está. */
interface AnimatedTile {
  sprite: Sprite;
  frames: readonly Texture[];
  /** Passos do relógio que cada quadro dura: 1 é o mais rápido; a casa usa mais. */
  ticksPerFrame: number;
  x: number;
  y: number;
}

/** Chamado quando o jogador toca ou clica num tile. */
export type TileTapHandler = (x: number, y: number) => void;

/** Opções do renderizador. */
interface RendererOptions {
  onTileTap: TileTapHandler;
  /** Os moradores podem ser pegos agora? */
  canCarry(): boolean;
  /** Morador solto num local de trabalho, ou fora de um (null). Resolve com `true` se ele ficou lá. */
  onResidentDrop(residentId: number, place: Place | null): Promise<boolean>;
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
 * 4. Animação barata. Cada construção é um Sprite cujos quadros são
 *    recortes de uma folha pronta (veja spriteSheets.ts). Um relógio único (8 quadros/s, 4 em
 *    máquina fraca) troca a textura só das construções visíveis e pede um
 *    desenho. As árvores são paradas. Sem nada animado na tela, o relógio não é reagendado e
 *    o jogo volta a ficar parado. Com a aba escondida, o navegador não roda
 *    o requestAnimationFrame e a corrente também para.
 *
 * Camadas, de baixo para cima:
 *   world
 *   ├── ground     (blocos de chão com grama e água, cada um um Graphics)
 *   ├── buildings  (um Sprite por construção, árvore ou morador na rua, ordenados pela profundidade)
 *   ├── cursor     (o losango de seleção)
 *   └── o morador na mão do jogador, se houver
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
  /** As imagens prontas de construções, árvores e moradores. */
  private sheets: SpriteSheets | null = null;
  /** Texturas da estrada por variante. São até 16, mas só as usadas são geradas. */
  private roads = new Map<number, Texture[]>();
  /** Só o que tem mais de 1 quadro: o relógio percorre só isto. */
  private animated = new Map<number, AnimatedTile>();
  private animationFps = 0;
  private animationTick = 0;
  private animationTimer: number | null = null;
  private camera: CameraController | null = null;
  private size = 0;
  private centered = false;
  private hovered: { x: number; y: number; color: number } | null = null;
  /** Quem o ponteiro pode pegar, desde que desceu até começar a arrastar. */
  private grabbable: { id: number; touch: boolean } | null = null;
  private carried: Carried | null = null;
  private edgePanning = false;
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
    const slow = this.options.lowEnd || this.app.renderer.name === 'canvas';
    this.animationFps = mapAnimationFps(slow);
    const sheets = await loadSpriteSheets(slow);
    this.sheets = sheets;
    this.walkers = new WalkerLayer(
      this.buildings,
      sheets,
      {
        limit: slow ? MAX_WALKERS.lowEnd : MAX_WALKERS.normal,
        coarse: slow,
        still: this.animationFps === 0, // "reduzir movimento": sem relógio, ninguém anda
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
      onHover: (screen) => {
        this.highlight(screen && this.pickTile(screen));
        // A mãozinha avisa que dá para pegar.
        this.app.canvas.style.cursor = screen && this.residentUnder(screen, false) !== null ? 'grab' : '';
      },
      canGrab: (screen, touch) => {
        const id = this.residentUnder(screen, touch);
        this.grabbable = id === null ? null : { id, touch };
        return id !== null;
      },
      onCarry: (screen) => this.carry(screen),
      onRelease: (dropped) => this.releaseCarried(dropped),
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
    this.roads.forEach((frames) => frames.forEach((texture) => texture.destroy(true)));
    this.roads.clear();
    this.sheets?.destroy();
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

    // Quem estava na mão pode ter ido embora (casa demolida em outra aba).
    if (this.carried) {
      const current = this.residents.find(({ id }) => id === this.carried?.resident.id);
      if (current) this.carried.resident = current;
      else this.releaseCarried(false);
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
    const tree = treeKindAt(x, y);
    const frames = tile
      ? this.texturesFor(tile, tileVariant(this.tiles, this.size, x, y, occupied))
      : tree
        ? this.spriteTextures(`tree:${treeVariant(x, y, tree)}`)
        : null;

    if (frames) {
      const pace = tile ? ticksPerFrame(tile) : 1;
      const sprite = new Sprite(this.currentTexture({ frames, ticksPerFrame: pace, x, y }));
      const top = tileToScreen(x, y);
      sprite.position.set(top.x + ART_FRAME.x, top.y + TILE_H / 2 + ART_FRAME.y);
      sprite.zIndex = x + y; // quem está mais "para baixo" na tela fica por cima
      sprite.cullable = true;
      this.buildings.addChild(sprite);
      this.sprites.set(index, sprite);
      if (frames.length > 1) this.animated.set(index, { sprite, frames, ticksPerFrame: pace, x, y });
    }
    this.requestRender();
  }

  /** A textura que uma construção mostra no passo atual do relógio. */
  private currentTexture({ frames, ticksPerFrame, x, y }: Omit<AnimatedTile, 'sprite'>): Texture | undefined {
    const step = Math.floor(this.animationTick / ticksPerFrame);
    return frames[animationFrame(step, x, y, frames.length)];
  }

  /** Os quadros de uma construção nesta variante. */
  private texturesFor(type: Exclude<Tile, null>, variant: number): readonly Texture[] {
    return type === 'road' ? this.roadTextures(variant) : this.spriteTextures(buildingSprite(type, variant));
  }

  /** Os quadros de uma construção ou árvore da folha de sprites. */
  private spriteTextures(name: SpriteName): readonly Texture[] {
    return this.sheets?.building(name) ?? [];
  }

  /**
   * A textura de uma estrada, desenhada na 1ª vez que a variante aparece e depois
   * guardada. Desenhar formas (Graphics) custa caro; copiar uma textura pronta é
   * barato, e sprites com a mesma textura são desenhados juntos pelo WebGL.
   */
  private roadTextures(variant: number): Texture[] {
    const cached = this.roads.get(variant);
    if (cached) return cached;
    const g = new Graphics();
    drawRoad(g, variant);
    const texture = this.app.renderer.generateTexture({
      target: g,
      frame: new Rectangle(ART_FRAME.x, ART_FRAME.y, ART_FRAME.width, ART_FRAME.height),
      resolution: this.app.renderer.resolution,
      antialias: false,
      textureSourceOptions: { scaleMode: 'nearest' },
    });
    g.destroy();
    this.roads.set(variant, [texture]);
    return [texture];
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

  /** O morador sob um ponto da tela, se a ferramenta atual permite pegá-lo. */
  private residentUnder(screen: { x: number; y: number }, touch: boolean): number | null {
    if (!this.walkers || !this.options.canCarry()) return null;
    const reach = (touch ? GRAB_REACH.touch : GRAB_REACH.mouse) / this.world.scale.x;
    // Com o mapa ampliado, a pessoa é maior que a folga: vale o corpo todo.
    return this.walkers.residentAt(this.world.toLocal(screen), Math.max(reach, PERSON_HEIGHT / 2 + 1));
  }

  /** Leva o morador pela mão até `pointer` (tela). Na 1ª chamada, tira-o do chão. */
  private carry(pointer: { x: number; y: number }): void {
    if (!this.carried) {
      const resident = this.residents.find(({ id }) => id === this.grabbable?.id);
      if (!resident || !this.grabbable) return;
      const sprite = new Sprite();
      this.world.addChild(sprite);
      this.carried = { resident, sprite, touch: this.grabbable.touch, pointer, travelled: 0, target: null };
      this.walkers?.hold(resident.id);
      this.app.canvas.style.cursor = 'grabbing';
    }
    this.carried.travelled += Math.abs(pointer.x - this.carried.pointer.x) + Math.abs(pointer.y - this.carried.pointer.y);
    this.carried.pointer = pointer;
    this.updateCarried();
    this.panAtEdge();
  }

  /** Redesenha quem está na mão e pinta o local de trabalho embaixo dele. */
  private updateCarried(): void {
    if (!this.carried) return;
    const { resident, sprite, touch, pointer, travelled } = this.carried;
    const hand = this.world.toLocal({ x: pointer.x, y: pointer.y - (touch ? TOUCH_LIFT : 0) });

    const kick = HANGING[Math.floor(travelled / 24) % HANGING.length]!;
    sprite.texture = this.sheets?.pose(lookOf(resident.id), resident.job ?? 'none', kick) ?? sprite.texture;
    // Com o mapa afastado, a pessoa não encolhe junto: continua visível na mão.
    const scale = Math.max(1, 1 / this.world.scale.x);
    sprite.scale.set(scale);
    sprite.position.set(hand.x + WALKER_FRAME.x * scale, hand.y + (WALKER_FRAME.y + PERSON_HEIGHT) * scale);

    const target = workplaceAt(this.tiles, this.size, hand);
    const changed = target?.x !== this.carried.target?.x || target?.y !== this.carried.target?.y;
    this.carried.target = target;
    if (!target) this.highlight(null);
    else if (changed) {
      const accepts = acceptsWorker(resident, target, this.residents, this.tiles, this.size);
      this.highlight(target, accepts ? CURSOR.accepts : CURSOR.refuses);
    }
    this.requestRender();
  }

  /**
   * Com alguém na mão e o ponteiro na beirada da tela, o mapa anda para aquele
   * lado: é como se chega a um trabalho que está fora da tela. É a única
   * sequência de quadros do front, e para sozinha ao sair da beirada ou soltar.
   */
  private panAtEdge(): void {
    if (this.edgePanning) return;
    this.edgePanning = true;
    let before = performance.now();
    const step = (now: number) => {
      const { width, height } = this.app.screen;
      const push = (at: number, end: number) => (at < EDGE.size ? 1 : at > end - EDGE.size ? -1 : 0);
      const dx = this.carried ? push(this.carried.pointer.x, width) : 0;
      const dy = this.carried ? push(this.carried.pointer.y, height) : 0;
      if (this.destroyed || (dx === 0 && dy === 0)) {
        this.edgePanning = false;
        return;
      }
      const distance = (EDGE.speed * Math.min(100, Math.max(0, now - before))) / 1000;
      before = now;
      this.world.x += dx * distance;
      this.world.y += dy * distance;
      // O meio da tela não sai do mapa: senão, uma mão esquecida o levaria embora.
      if (!this.pickTile({ x: width / 2, y: height / 2 })) {
        this.world.x -= dx * distance;
        this.world.y -= dy * distance;
        this.edgePanning = false;
        return;
      }
      this.updateCarried();
      requestAnimationFrame(step);
    };
    step(before);
  }

  /** Solta quem está na mão. `dropped` = o jogador soltou de propósito, então vale como entrega. */
  private releaseCarried(dropped: boolean): void {
    this.grabbable = null;
    if (!this.carried) return;
    const { resident, sprite, target } = this.carried;
    this.carried = null;
    sprite.destroy();
    this.highlight(null);
    this.app.canvas.style.cursor = '';

    /** Devolve o morador ao mapa: dentro do trabalho, se foi aceito, ou onde estava. */
    const finish = (accepted: boolean) => {
      if (this.destroyed || this.carried) return;
      const now = this.clock.seconds(performance.now());
      if (accepted) this.walkers?.deliver(resident.id, now);
      this.walkers?.hold(null);
      this.walkers?.update(now);
      this.requestRender();
    };
    if (!dropped) return finish(false);
    // Até a resposta do servidor ele continua escondido, para não piscar em casa.
    void this.options.onResidentDrop(resident.id, target).then(finish);
  }

  /** Desenha o losango de seleção no tile indicado (ou apaga, se null). */
  private highlight(tile: { x: number; y: number } | null, color = CURSOR.normal): void {
    // O mouse gera dezenas de eventos por segundo. Só redesenha se mudou de tile.
    if (tile?.x === this.hovered?.x && tile?.y === this.hovered?.y && (!tile || color === this.hovered?.color)) return;
    this.hovered = tile && { x: tile.x, y: tile.y, color };
    this.cursor.clear();
    if (tile) {
      const top = tileToScreen(tile.x, tile.y);
      this.cursor.poly(diamond(top.x, top.y + TILE_H / 2)).stroke({ width: 2, color });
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
            const { tones, edge } = groundColors(x, y);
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
