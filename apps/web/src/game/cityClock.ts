// O relógio da cidade no navegador. O servidor diz o tick a cada 2 segundos;
// entre um aviso e outro, este relógio segue sozinho, para os moradores andarem
// sem solavanco. Puro: recebe a hora de fora, então dá para testar.

import { TICK_MS } from '@sim-sitio/shared';

/** Só acerta o relógio se a diferença passar disto: acertar por qualquer atraso da rede faria as pessoas pularem. */
const TOLERANCE_SECONDS = 3;

/** Converte os ticks do servidor em segundos contínuos. */
export class CityClock {
  private base: { seconds: number; at: number } | null = null;

  /** Recebe o tick do servidor. `now` em milissegundos (performance.now). */
  sync(tick: number, now: number): void {
    const seconds = (tick * TICK_MS) / 1000;
    if (this.base && Math.abs(this.seconds(now) - seconds) <= TOLERANCE_SECONDS) return;
    this.base = { seconds, at: now };
  }

  /** Segundos de vida da cidade neste instante. */
  seconds(now: number): number {
    return this.base ? this.base.seconds + (now - this.base.at) / 1000 : 0;
  }
}
