// Guarda as cidades ativas na memória, roda o tick de simulação, aplica os
// comandos dos jogadores e avisa as salas do Socket.IO sobre cada mudança.

import type { Server } from 'socket.io';
import {
  TICK_MS,
  tileIndex,
  type AssignJobPayload,
  type BuildPayload,
  type CityState,
  type ClientToServerEvents,
  type CommandResult,
  type DemolishPayload,
  type ServerToClientEvents,
  type SendToWorkPayload,
  type TouchTreePayload,
} from '@sim-sitio/shared';
import { applyAssignJob, applyBuild, applyDemolish, applySendToWork, applyTouchTree, type CommandOutcome } from './commands';
import { createCity, findCity, saveCity } from './cityRepository';
import { simulateTick } from './simulation';

/** Salva no banco a cada N ticks (15 × 2s = 30s), não a cada tick. */
const SAVE_EVERY_TICKS = 15;

type Io = Server<ClientToServerEvents, ServerToClientEvents>;

/** Nome da sala do Socket.IO de uma cidade: todos que a veem recebem os eventos dela. */
export const roomOf = (cityId: string) => `city:${cityId}`;

/**
 * Mantém as cidades ativas NA MEMÓRIA e roda o loop de simulação.
 *
 * Por que memória e não o banco a cada tick? Ler e gravar no Postgres a cada
 * 2 segundos por cidade não escala, e a memória é milhares de vezes mais rápida.
 * O banco vira o lugar onde a cidade "dorme": salvamos de tempos em tempos e
 * ao desligar o servidor. O custo: se o processo cair de repente, perdemos
 * até 30s de jogo. Para um city builder, é uma troca aceitável.
 *
 * Por que não há "race condition" entre comandos e ticks? O Node roda o seu
 * JavaScript numa thread só: um comando e um tick nunca executam ao mesmo
 * tempo, cada um termina antes do próximo começar.
 */
export class CityManager {
  private cities = new Map<string, CityState>();
  /** Evita carregar a mesma cidade duas vezes se dois jogadores entrarem juntos. */
  private loading = new Map<string, Promise<CityState | null>>();
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly io: Io) {}

  /** Liga o relógio da simulação. */
  start(): void {
    this.timer = setInterval(() => this.tickAll(), TICK_MS);
  }

  /** Para o relógio e salva todas as cidades. Usado no desligamento. */
  async stop(): Promise<void> {
    clearInterval(this.timer);
    await this.saveAll();
  }

  /** Devolve a cidade da memória ou carrega do banco. */
  async load(cityId: string): Promise<CityState | null> {
    const inMemory = this.cities.get(cityId);
    if (inMemory) return inMemory;

    let pending = this.loading.get(cityId);
    if (!pending) {
      pending = findCity(cityId).then((state) => {
        if (state) this.cities.set(state.id, state);
        this.loading.delete(cityId);
        return state;
      });
      this.loading.set(cityId, pending);
    }
    return pending;
  }

  /** Cria uma cidade no banco e já a deixa carregada na memória. */
  async create(name: string): Promise<CityState> {
    const state = await createCity(name);
    this.cities.set(state.id, state);
    return state;
  }

  /** Aplica um pedido de construção na cidade. */
  build(cityId: string, cmd: BuildPayload): CommandResult {
    return this.runCommand(cityId, applyBuild, cmd, cmd);
  }

  /** Aplica um pedido de demolição na cidade. */
  demolish(cityId: string, cmd: DemolishPayload): CommandResult {
    return this.runCommand(cityId, applyDemolish, cmd, cmd);
  }

  /** Aplica a escolha de função de um morador. */
  assignJob(cityId: string, cmd: AssignJobPayload): CommandResult {
    return this.runCommand(cityId, applyAssignJob, cmd);
  }

  /** Aplica a ida de um morador para o local que o jogador apontou. */
  sendToWork(cityId: string, cmd: SendToWorkPayload): CommandResult {
    return this.runCommand(cityId, applySendToWork, cmd);
  }

  /** Aplica o toque numa árvore. */
  touchTree(cityId: string, cmd: TouchTreePayload): CommandResult {
    return this.runCommand(cityId, applyTouchTree, cmd);
  }

  /**
   * Roda um comando puro na cidade. Se der certo, troca o estado e avisa a
   * sala só do que mudou. `tile` é o tile em que o comando mexe, se houver.
   */
  private runCommand<C>(
    cityId: string,
    apply: (state: CityState, cmd: C) => CommandOutcome,
    cmd: C,
    tile?: { x: number; y: number },
  ): CommandResult {
    const state = this.cities.get(cityId);
    if (!state) return { ok: false, error: 'Cidade não carregada.' };

    const outcome = apply(state, cmd);
    if (!outcome.ok) return outcome;

    this.cities.set(cityId, outcome.state);
    const room = this.io.to(roomOf(cityId));
    if (tile) {
      const building = outcome.state.tiles[tileIndex(outcome.state.size, tile.x, tile.y)] ?? null;
      room.emit('city:tile', { x: tile.x, y: tile.y, building });
    }
    if (state.resources !== outcome.state.resources) {
      room.emit('city:tick', { tick: outcome.state.tick, resources: outcome.state.resources });
    }
    this.announceResidents(state, outcome.state);
    return { ok: true };
  }

  /** Manda a lista de moradores à sala só se ela mudou. Comparar a referência basta: o estado é imutável. */
  private announceResidents(before: CityState, after: CityState): void {
    if (before.residents === after.residents) return;
    this.io.to(roomOf(after.id)).emit('city:residents', after.residents);
  }

  /** Avança um tick em todas as cidades carregadas e salva de tempos em tempos. */
  private tickAll(): void {
    for (const [id, state] of this.cities) {
      let next: CityState;
      try {
        next = simulateTick(state);
      } catch (err) {
        // Um bug na simulação de uma cidade não pode derrubar as outras.
        console.error(`Erro ao simular a cidade ${id}:`, err);
        continue;
      }
      this.cities.set(id, next);

      this.io.to(roomOf(id)).emit('city:tick', {
        tick: next.tick,
        resources: next.resources,
      });
      this.announceResidents(state, next);

      if (next.tick % SAVE_EVERY_TICKS === 0) {
        // Sem `await`: o loop não espera o banco. É seguro porque o estado é
        // imutável: o objeto `next` nunca muda depois de criado, mesmo
        // enquanto ainda está sendo gravado.
        saveCity(next).catch((err) => console.error(`Erro ao salvar a cidade ${id}:`, err));
      }
    }
  }

  /** Salva todas as cidades em paralelo. */
  private async saveAll(): Promise<void> {
    await Promise.all([...this.cities.values()].map(saveCity));
  }
}
