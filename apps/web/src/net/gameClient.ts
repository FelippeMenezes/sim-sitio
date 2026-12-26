// Conexão do navegador com o servidor (Socket.IO): entra na cidade, envia
// comandos, reconecta sozinho e repassa o que chega para o mapa e para o HUD.

import { io, type Socket } from 'socket.io-client';
import type {
  BuildingType,
  CityState,
  ClientToServerEvents,
  CommandResult,
  JobType,
  Resident,
  Resources,
  ServerToClientEvents,
  TileChange,
} from '@sim-sitio/shared';

const CITY_ID_KEY = 'sim-sitio:cityId';
const ACK_TIMEOUT_MS = 5000;

/** Estado da conexão mostrado no HUD. */
export type ConnectionStatus = 'connecting' | 'online' | 'offline';

/** O que a interface React precisa: pouca coisa, sem o mapa. */
export interface HudSnapshot {
  status: ConnectionStatus;
  cityName: string | null;
  tick: number;
  resources: Resources | null;
  residents: readonly Resident[];
}

/** Eventos que interessam ao mapa: estado completo, um tile, os moradores ou o relógio. */
type MapListener =
  | { type: 'state'; state: CityState }
  | { type: 'tile'; change: TileChange }
  | { type: 'residents'; residents: readonly Resident[] }
  | { type: 'tick'; tick: number };

/**
 * Ponte entre o servidor e as duas "telas" do jogo:
 *  - o mapa (PixiJS), que ouve `onMap` e redesenha só o que mudou;
 *  - o HUD (React), que usa `subscribe`/`getSnapshot` com useSyncExternalStore.
 *
 * O mapa não passa pelo React de propósito: re-renderizar componentes a cada
 * mudança de tile seria lento, e o PixiJS já sabe desenhar sozinho.
 */
export class GameClient {
  private socket: Socket<ServerToClientEvents, ClientToServerEvents>;
  private snapshot: HudSnapshot = {
    status: 'connecting',
    cityName: null,
    tick: 0,
    resources: null,
    residents: [],
  };
  private hudListeners = new Set<() => void>();
  private mapListeners = new Set<(event: MapListener) => void>();
  private lastState: CityState | null = null;

  constructor() {
    // Em produção o servidor mora em outro endereço (Render), definido em
    // VITE_SERVER_URL na hora do build. Sem ela (dev), conecta na mesma
    // origem da página e o proxy do Vite repassa.
    const serverUrl = import.meta.env.VITE_SERVER_URL;
    this.socket = serverUrl ? io(serverUrl, { autoConnect: false }) : io({ autoConnect: false });

    // Também dispara a cada RECONEXÃO (ex.: voltou do background no iOS).
    // Por isso pedimos o estado completo de novo toda vez.
    this.socket.on('connect', () => void this.join());
    this.socket.on('disconnect', (reason) => {
      this.setHud({ status: 'offline' });
      // Se foi o SERVIDOR que encerrou (ex.: reiniciou num deploy), o Socket.IO
      // não reconecta sozinho, porque entende que fomos "expulsos".
      // Num jogo, queremos voltar assim que o servidor subir de novo.
      if (reason === 'io server disconnect') this.socket.connect();
    });
    this.socket.io.on('reconnect_attempt', () => this.setHud({ status: 'connecting' }));

    this.socket.on('city:state', (state) => {
      this.lastState = state;
      this.setHud({
        cityName: state.name,
        tick: state.tick,
        resources: state.resources,
        residents: state.residents,
      });
      this.emitMap({ type: 'state', state });
    });

    this.socket.on('city:tick', (update) => {
      this.setHud(update);
      this.emitMap({ type: 'tick', tick: update.tick });
    });
    this.socket.on('city:residents', (residents) => {
      this.setHud({ residents });
      this.emitMap({ type: 'residents', residents });
    });
    this.socket.on('city:tile', (change) => this.emitMap({ type: 'tile', change }));
  }

  /** Abre a conexão com o servidor. */
  connect(): void {
    this.socket.connect();
  }

  /** Fecha a conexão. */
  disconnect(): void {
    this.socket.disconnect();
  }

  /** Pede ao servidor para construir no tile (x, y). */
  async build(x: number, y: number, building: BuildingType): Promise<CommandResult> {
    return this.send(() =>
      this.socket.timeout(ACK_TIMEOUT_MS).emitWithAck('city:build', { x, y, building }),
    );
  }

  /** Pede ao servidor para demolir o tile (x, y). */
  async demolish(x: number, y: number): Promise<CommandResult> {
    return this.send(() => this.socket.timeout(ACK_TIMEOUT_MS).emitWithAck('city:demolish', { x, y }));
  }

  /** Pede ao servidor para dar uma função a um morador. */
  async assignJob(residentId: number, job: JobType): Promise<CommandResult> {
    return this.send(() =>
      this.socket.timeout(ACK_TIMEOUT_MS).emitWithAck('city:assignJob', { residentId, job }),
    );
  }

  /** Pede ao servidor para o morador trabalhar na construção do tile (x, y). */
  async sendToWork(residentId: number, x: number, y: number): Promise<CommandResult> {
    return this.send(() =>
      this.socket.timeout(ACK_TIMEOUT_MS).emitWithAck('city:sendToWork', { residentId, x, y }),
    );
  }

  /** Avisa o servidor que o jogador tocou na árvore do tile (x, y). */
  async touchTree(x: number, y: number): Promise<CommandResult> {
    return this.send(() => this.socket.timeout(ACK_TIMEOUT_MS).emitWithAck('city:touchTree', { x, y }));
  }

  // --- Para o React (useSyncExternalStore) -------------------------------

  /** Registra um ouvinte do HUD. Devolve a função que cancela o registro. */
  subscribe = (listener: () => void): (() => void) => {
    this.hudListeners.add(listener);
    return () => this.hudListeners.delete(listener);
  };

  /** Estado atual do HUD (mesmo objeto enquanto nada mudar). */
  getSnapshot = (): HudSnapshot => this.snapshot;

  // --- Para o mapa (PixiJS) -----------------------------------------------

  /** Registra um ouvinte do mapa. Devolve a função que cancela o registro. */
  onMap(listener: (event: MapListener) => void): () => void {
    this.mapListeners.add(listener);
    // Quem chega atrasado recebe o último estado na hora.
    if (this.lastState) listener({ type: 'state', state: this.lastState });
    return () => this.mapListeners.delete(listener);
  }

  // --- Internos ------------------------------------------------------------

  /** Entra na cidade salva no navegador (ou cria uma) e guarda o id dela. */
  private async join(): Promise<void> {
    const cityId = localStorage.getItem(CITY_ID_KEY);
    try {
      const res = await this.socket.timeout(ACK_TIMEOUT_MS).emitWithAck('city:join', { cityId });
      if (res.ok) {
        localStorage.setItem(CITY_ID_KEY, res.cityId);
        this.setHud({ status: 'online' });
      } else {
        console.error(res.error);
        this.setHud({ status: 'offline' });
      }
    } catch {
      this.setHud({ status: 'offline' });
    }
  }

  /** Envia um comando tratando falta de conexão e falta de resposta. */
  private async send(request: () => Promise<CommandResult>): Promise<CommandResult> {
    if (!this.socket.connected) return { ok: false, error: 'Sem conexão com o servidor.' };
    try {
      return await request();
    } catch {
      return { ok: false, error: 'O servidor não respondeu a tempo.' };
    }
  }

  /** Atualiza o estado do HUD e avisa o React. */
  private setHud(patch: Partial<HudSnapshot>): void {
    // Objeto NOVO a cada mudança: é assim que o React percebe que algo mudou.
    this.snapshot = { ...this.snapshot, ...patch };
    this.hudListeners.forEach((listener) => listener());
  }

  /** Repassa um evento de mapa a todos os ouvintes. */
  private emitMap(event: MapListener): void {
    this.mapListeners.forEach((listener) => listener(event));
  }
}

/** Conexão única do jogo, compartilhada por toda a interface. */
export const gameClient = new GameClient();
