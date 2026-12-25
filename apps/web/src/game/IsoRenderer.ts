// Desenho do mapa isométrico com PixiJS: chão, construções e cursor, com
// desenho sob demanda e culling para rodar em máquinas fracas.

// Apesar do nome, este módulo faz o PixiJS funcionar SEM eval: troca o código
// de shader gerado em tempo de execução por versões pré-escritas. Assim a CSP
// continua proibindo 'unsafe-eval' (veja vite.config.ts).
import 'pixi.js/unsafe-eval';
import { Application, Container, Culler, Graphics, Ticker } from 'pixi.js';
import { BUILDINGS, tileIndex, type CityState, type Tile } from '@sim-sitio/shared';
import { CameraController } from './CameraController';
import { TILE_H, diamond, screenToTile, tileToScreen } from './iso';
import { rendererPreference } from './performance';

// Paleta do chão, inspirada nos city builders isométricos dos anos 90.
const GRASS = [0x4f9a3f, 0x4a923b];
const GRASS_EDGE = 0x3a7a2e;
const DIRT_LEFT = 0x8a5a2b;
const DIRT_RIGHT = 0x6e4520;
const MAP_DEPTH = 18; // espessura do "bloco de terra" sob o mapa
const OUTLINE = { width: 1, color: 0x1a1a1a, alpha: 0.6 };
/** O chão é dividido em blocos de N×N tiles para pular o que está fora da tela. */
const CHUNK = 8;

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
 * Camadas, de baixo para cima:
 *   world
 *   ├── ground     (blocos de chão, cada um um Graphics)
 *   ├── buildings  (um Graphics por construção, ordenados pela profundidade)
 *   └── cursor     (o losango amarelo de seleção)
 */
export class IsoRenderer {
  private app = new Application();
  private world = new Container();
  private ground = new Container();
  private buildings = new Container({ sortableChildren: true });
  private cursor = new Graphics();
  private sprites = new Map<number, Graphics>();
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
    this.camera?.destroy();
    this.app.destroy({ removeView: true }, { children: true });
  }

  /** Redesenha a cidade inteira: na entrada e a cada reconexão. */
  setCity(state: CityState): void {
    this.size = state.size;
    this.drawGround();

    this.buildings.removeChildren().forEach((child) => child.destroy());
    this.sprites.clear();
    state.tiles.forEach((tile, index) => {
      if (tile) this.setTile(index % state.size, Math.floor(index / state.size), tile);
    });

    if (!this.centered) {
      this.centerOn(state.size / 2, state.size / 2);
      this.centered = true;
    }
    this.requestRender();
  }

  /** Redesenha um tile só: o caminho rápido, usado quando algo é construído. */
  setTile(x: number, y: number, tile: Tile): void {
    const index = tileIndex(this.size, x, y);
    this.sprites.get(index)?.destroy();
    this.sprites.delete(index);

    if (tile) {
      const g = drawBuilding(x, y, tile);
      g.zIndex = x + y; // quem está mais "para baixo" na tela fica por cima
      g.cullable = true;
      this.buildings.addChild(g);
      this.sprites.set(index, g);
    }
    this.requestRender();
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
            const top = tileToScreen(x, y);
            chunk
              .poly(diamond(top.x, top.y + TILE_H / 2))
              .fill(GRASS[(x + y) % 2]!)
              .stroke({ width: 1, color: GRASS_EDGE, alpha: 0.5 });
          }
        }
        chunk.cullable = true;
        this.ground.addChild(chunk);
      }
    }
  }
}

/**
 * Um bloco isométrico: topo (losango) + face esquerda + face direita.
 * É um placeholder até termos sprites de pixel art de verdade.
 */
function drawBuilding(x: number, y: number, type: NonNullable<Tile>): Graphics {
  const def = BUILDINGS[type];
  const { top: cTop, left: cLeft, right: cRight } = def.colors;
  const h = def.height;
  const top = tileToScreen(x, y);
  const cx = top.x;
  const cy = top.y + TILE_H / 2;
  const scale = h === 0 ? 1 : 0.8; // construções altas ficam num "lote" menor

  const g = new Graphics();
  const [tx, ty, rx, ry, bx, by, lx, ly] = diamond(cx, cy, scale) as [
    number, number, number, number, number, number, number, number,
  ];

  if (h > 0) {
    g.poly([lx, ly - h, bx, by - h, bx, by, lx, ly]).fill(cLeft).stroke(OUTLINE);
    g.poly([bx, by - h, rx, ry - h, rx, ry, bx, by]).fill(cRight).stroke(OUTLINE);
  }
  g.poly([tx, ty - h, rx, ry - h, bx, by - h, lx, ly - h]).fill(cTop).stroke(OUTLINE);
  return g;
}
