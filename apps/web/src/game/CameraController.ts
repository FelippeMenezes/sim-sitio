// Controle da câmera do mapa: arrastar, pinça, roda do mouse e toque,
// tudo via Pointer Events direto no canvas.

import type { Container } from 'pixi.js';

/** Ponto em pixels. */
interface Point {
  x: number;
  y: number;
}

/** Avisos que a câmera manda para quem a usa (o IsoRenderer). */
interface CameraCallbacks {
  /** A câmera mexeu (arrasto ou zoom): hora de redesenhar. */
  onChange(): void;
  /** Toque ou clique "limpo" (sem arrastar): posição na tela. */
  onTap(screen: Point): void;
  /**
   * O dedo desceu aqui: há algo para pegar? Se sim, arrastar leva essa coisa em
   * vez de mover o mapa.
   */
  canGrab(screen: Point, touch: boolean): boolean;
  /** Levando o que foi pego: a posição do ponteiro na tela. */
  onCarry(screen: Point): void;
  /** Soltou o que levava. `false` = gesto cancelado, não vale como entrega. */
  onRelease(dropped: boolean): void;
  /** Mouse passando por cima (só desktop). `null` quando sai do canvas. */
  onHover(screen: Point | null): void;
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
/** Quanto o dedo pode se mexer e ainda contar como toque, não arrasto. */
const TAP_TOLERANCE_PX = 8;

/**
 * Move e dá zoom no mapa usando Pointer Events: UMA API para mouse, toque e
 * caneta. Gestos:
 *   - 1 dedo ou mouse arrastando  → move o mapa
 *   - arrastando algo que se pega → leva essa coisa (veja canGrab)
 *   - 2 dedos (pinça)              → zoom e movimento
 *   - roda do mouse                → zoom
 *   - tocar/clicar sem arrastar    → onTap
 *
 * Não usamos o sistema de eventos do PixiJS aqui: gestos multitoque ficam
 * mais simples ouvindo o canvas direto.
 */
export class CameraController {
  private pointers = new Map<number, Point>();
  private downAt: Point | null = null;
  /** Vira true quando o gesto deixou de ser um "toque". */
  private gestured = false;
  /** O gesto começou em cima de algo que se pega. Só vira "levar" ao arrastar: parado, ainda é toque. */
  private grabbed = false;
  private lastPinch: { dist: number; mid: Point } | null = null;
  private abort = new AbortController();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly world: Container,
    private readonly callbacks: CameraCallbacks,
  ) {
    const opts = { signal: this.abort.signal };
    canvas.addEventListener('pointerdown', this.onDown, opts);
    canvas.addEventListener('pointermove', this.onMove, opts);
    canvas.addEventListener('pointerup', this.onUp, opts);
    canvas.addEventListener('pointercancel', this.onCancel, opts);
    canvas.addEventListener('pointerleave', () => callbacks.onHover(null), opts);
    // passive: false para poder chamar preventDefault e impedir o scroll da página.
    canvas.addEventListener('wheel', this.onWheel, { ...opts, passive: false });
  }

  /** Remove todos os ouvintes do canvas de uma vez (via AbortController). */
  destroy(): void {
    this.abort.abort();
  }

  /** Zoom mantendo fixo o ponto da tela sob o dedo ou o mouse. */
  zoomAt(screen: Point, factor: number): void {
    const oldScale = this.world.scale.x;
    const newScale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, oldScale * factor));
    // Ponto do mundo que está sob o cursor, antes do zoom...
    const wx = (screen.x - this.world.x) / oldScale;
    const wy = (screen.y - this.world.y) / oldScale;
    this.world.scale.set(newScale);
    // ...continua sob o cursor depois.
    this.world.position.set(screen.x - wx * newScale, screen.y - wy * newScale);
    this.callbacks.onChange();
  }

  /** Posição do evento relativa ao canvas. */
  private pos(e: PointerEvent | WheelEvent): Point {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  /** Dedo ou botão desceu: começa um possível toque, ou uma pinça se for o 2º dedo. */
  private onDown = (e: PointerEvent) => {
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, this.pos(e));

    if (this.pointers.size === 1) {
      this.downAt = this.pos(e);
      this.gestured = false;
      this.grabbed = this.callbacks.canGrab(this.downAt, e.pointerType !== 'mouse');
    } else if (this.pointers.size === 2) {
      this.letGo(false); // o 2º dedo quer dar zoom: devolve o que estava na mão
      this.gestured = true; // dois dedos nunca viram toque
      this.lastPinch = this.pinch();
    }
  };

  /** Movimento: hover do mouse, arrasto com 1 dedo ou pinça com 2. */
  private onMove = (e: PointerEvent) => {
    const prev = this.pointers.get(e.pointerId);
    const current = this.pos(e);

    if (!prev) {
      // Ponteiro sem botão apertado: é o mouse passeando.
      if (e.pointerType === 'mouse') this.callbacks.onHover(current);
      return;
    }
    this.pointers.set(e.pointerId, current);

    if (this.pointers.size === 1) {
      if (this.downAt && distance(this.downAt, current) > TAP_TOLERANCE_PX) {
        this.gestured = true;
      }
      if (this.gestured && this.grabbed) {
        this.callbacks.onCarry(current);
      } else if (this.gestured) {
        this.world.x += current.x - prev.x;
        this.world.y += current.y - prev.y;
        this.callbacks.onChange();
      }
    } else if (this.pointers.size === 2 && this.lastPinch) {
      const now = this.pinch();
      this.world.x += now.mid.x - this.lastPinch.mid.x;
      this.world.y += now.mid.y - this.lastPinch.mid.y;
      if (this.lastPinch.dist > 0) this.zoomAt(now.mid, now.dist / this.lastPinch.dist);
      this.lastPinch = now;
      this.callbacks.onChange();
    }
  };

  /** Dedo ou botão subiu: se não arrastou, conta como toque no tile. */
  private onUp = (e: PointerEvent) => {
    if (this.pointers.size === 1 && !this.gestured) {
      this.callbacks.onTap(this.pos(e));
    }
    // Num gesto rápido, o último movimento avisado fica para trás de onde soltou.
    if (this.grabbed && this.gestured) this.callbacks.onCarry(this.pos(e));
    this.letGo(true);
    this.release(e.pointerId);
  };

  /** O sistema cancelou o gesto (ex.: notificação no celular): nunca vira toque. */
  private onCancel = (e: PointerEvent) => {
    this.letGo(false);
    this.gestured = true;
    this.release(e.pointerId);
  };

  /** Encerra o "levar", se havia algo na mão. */
  private letGo(dropped: boolean): void {
    if (this.grabbed && this.gestured) this.callbacks.onRelease(dropped);
    this.grabbed = false;
  }

  /** Esquece um ponteiro que saiu e encerra a pinça se for o caso. */
  private release(pointerId: number): void {
    this.pointers.delete(pointerId);
    if (this.pointers.size < 2) this.lastPinch = null;
    if (this.pointers.size === 0) this.downAt = null;
  }

  /** Roda do mouse: zoom no ponto do cursor. */
  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.zoomAt(this.pos(e), Math.exp(-e.deltaY * 0.0015));
  };

  /** Distância e ponto médio entre os dois dedos da pinça. */
  private pinch(): { dist: number; mid: Point } {
    const [a, b] = [...this.pointers.values()] as [Point, Point];
    return {
      dist: distance(a, b),
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  }
}

/** Distância em pixels entre dois pontos. */
function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
