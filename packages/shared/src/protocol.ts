// "Contrato" da conversa entre navegador e servidor via WebSocket (Socket.IO).
//
// Regra de ouro do servidor autoritativo: o cliente envia só INTENÇÕES
// ("quero construir aqui"), nunca resultados ("agora tenho 300 de ouro").
// O servidor valida tudo, porque qualquer pessoa pode abrir o DevTools e
// mandar o que quiser. A validação fica em schemas.ts, só no servidor.

import type { BuildingType, CityState, Resources } from './city';
import type { JobType, Resident } from './residents';

// --- Pedidos do cliente ---------------------------------------------------
// Aqui são só TIPOS: somem na compilação e não pesam nada no navegador.

/** Pedido para entrar numa cidade. `null` cria uma cidade nova. */
export interface JoinPayload {
  cityId: string | null;
}

/** Pedido para construir `building` no tile (x, y). */
export interface BuildPayload {
  x: number;
  y: number;
  building: BuildingType;
}

/** Pedido para demolir o que estiver no tile (x, y). */
export interface DemolishPayload {
  x: number;
  y: number;
}

/** Pedido para dar ou trocar a função de um morador. */
export interface AssignJobPayload {
  residentId: number;
  job: JobType;
}

/** Pedido para um morador trabalhar num local específico: o da construção no tile (x, y). */
export interface SendToWorkPayload {
  residentId: number;
  x: number;
  y: number;
}

/** Aviso de que o jogador tocou na árvore do tile (x, y). */
export interface TouchTreePayload {
  x: number;
  y: number;
}

// --- Respostas -------------------------------------------------------------

/** Resposta (ack) a um comando: sucesso ou mensagem de erro para o jogador. */
export type CommandResult = { ok: true } | { ok: false; error: string };
/** Resposta ao `city:join`: o id da cidade aberta ou o erro. */
export type JoinResult = { ok: true; cityId: string } | { ok: false; error: string };

/** Enviado a cada tick: só o que muda o tempo todo, sem o mapa inteiro. */
export interface TickUpdate {
  tick: number;
  resources: Resources;
}

/** Enviado quando um tile muda. Mandar só a diferença economiza banda no celular. */
export interface TileChange {
  x: number;
  y: number;
  building: BuildingType | null;
}

// --- Eventos tipados do Socket.IO ----------------------------------------

/** Eventos que o navegador envia ao servidor (com callback de resposta). */
export interface ClientToServerEvents {
  'city:join': (payload: JoinPayload, ack: (res: JoinResult) => void) => void;
  'city:build': (payload: BuildPayload, ack: (res: CommandResult) => void) => void;
  'city:demolish': (payload: DemolishPayload, ack: (res: CommandResult) => void) => void;
  'city:assignJob': (payload: AssignJobPayload, ack: (res: CommandResult) => void) => void;
  'city:sendToWork': (payload: SendToWorkPayload, ack: (res: CommandResult) => void) => void;
  'city:touchTree': (payload: TouchTreePayload, ack: (res: CommandResult) => void) => void;
}

/** Eventos que o servidor envia ao navegador. */
export interface ServerToClientEvents {
  /** Estado completo: ao entrar e ao reconectar. */
  'city:state': (state: CityState) => void;
  'city:tick': (update: TickUpdate) => void;
  'city:tile': (change: TileChange) => void;
  /** A lista de moradores, só quando ela muda (chegada, demissão, estrada cortada...). */
  'city:residents': (residents: Resident[]) => void;
}
