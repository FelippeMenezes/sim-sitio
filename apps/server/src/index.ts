// Ponto de entrada do servidor: sobe o Fastify (HTTP) e o Socket.IO (WebSocket),
// valida cada evento recebido e repassa ao CityManager. Também cuida do
// desligamento limpo, salvando as cidades antes de sair.

import 'dotenv/config';
import Fastify from 'fastify';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@sim-sitio/shared';
import {
  assignJobPayloadSchema,
  buildPayloadSchema,
  demolishPayloadSchema,
  joinPayloadSchema,
  sendToWorkPayloadSchema,
  touchTreePayloadSchema,
} from '@sim-sitio/shared/schemas';
import { CityManager, roomOf } from './game/CityManager';
import { prisma } from './db';
import { createRateLimiter, isOriginAllowed, parseAllowedOrigins } from './security';

/** Dados guardados em cada conexão: a cidade em que o jogador está. */
interface SocketData {
  cityId?: string;
}

// Sites autorizados a abrir o jogo (ex.: "https://jogo.sualoja.com.br").
// Em produção a lista é OBRIGATÓRIA: sem ela o servidor nem sobe. Melhor
// falhar na hora do deploy do que ficar aberto sem ninguém perceber.
const allowedOrigins = parseAllowedOrigins(process.env.ALLOWED_ORIGINS);
if (process.env.NODE_ENV === 'production' && allowedOrigins === null) {
  throw new Error('ALLOWED_ORIGINS é obrigatória em produção.');
}

// Cidades novas, no servidor inteiro: no máximo 10 de uma vez e 1 a cada 6 s.
// Protege o banco grátis (1 GB) de alguém criando cidades sem parar.
const canCreateCity = createRateLimiter({ capacity: 10, refillPerSecond: 1 / 6 });
const TOO_FAST = { ok: false as const, error: 'Calma! Muitos pedidos seguidos. Tente de novo.' };

const app = Fastify({ logger: true });
app.get('/health', async () => ({ ok: true }));

// O Socket.IO usa o mesmo servidor HTTP do Fastify. A reconexão automática
// dele cobre o caso do celular: o iOS congela a aba e a conexão cai.
const io = new Server<ClientToServerEvents, ServerToClientEvents, object, SocketData>(app.server, {
  // `cors` vale para as requisições HTTP do Socket.IO...
  cors: { origin: allowedOrigins ?? true },
  // ...e `allowRequest` vale para TODAS, inclusive o WebSocket, que o
  // navegador não protege com CORS.
  allowRequest: (req, callback) => callback(null, isOriginAllowed(req.headers.origin, allowedOrigins)),
});

const cities = new CityManager(io);

// Liga os eventos de cada jogador que conecta. Todo payload passa pelo zod
// antes de ser usado: o que vem da rede não é confiável.
io.on('connection', (socket) => {
  const invalid = { ok: false as const, error: 'Dados inválidos.' };
  // Cada jogador: rajada de até 10 comandos, depois 5 por segundo.
  // Sobra para quem clica rápido e barra quem manda pedidos via script.
  const canRunCommand = createRateLimiter({ capacity: 10, refillPerSecond: 5 });

  socket.on('city:join', async (payload, ack) => {
    const parsed = joinPayloadSchema.safeParse(payload);
    if (!parsed.success) return ack(invalid);

    try {
      const { cityId } = parsed.data;
      let city = cityId ? await cities.load(cityId) : null;
      if (!city) {
        if (!canCreateCity()) return ack(TOO_FAST);
        city = await cities.create('Nova Vila');
      }

      if (socket.data.cityId) await socket.leave(roomOf(socket.data.cityId));
      socket.data.cityId = city.id;
      await socket.join(roomOf(city.id));

      socket.emit('city:state', city);
      ack({ ok: true, cityId: city.id });
    } catch (err) {
      app.log.error(err);
      ack({ ok: false, error: 'Erro ao carregar a cidade.' });
    }
  });

  socket.on('city:build', (payload, ack) => {
    const parsed = buildPayloadSchema.safeParse(payload);
    if (!parsed.success || !socket.data.cityId) return ack(invalid);
    if (!canRunCommand()) return ack(TOO_FAST);
    ack(cities.build(socket.data.cityId, parsed.data));
  });

  socket.on('city:demolish', (payload, ack) => {
    const parsed = demolishPayloadSchema.safeParse(payload);
    if (!parsed.success || !socket.data.cityId) return ack(invalid);
    if (!canRunCommand()) return ack(TOO_FAST);
    ack(cities.demolish(socket.data.cityId, parsed.data));
  });

  socket.on('city:assignJob', (payload, ack) => {
    const parsed = assignJobPayloadSchema.safeParse(payload);
    if (!parsed.success || !socket.data.cityId) return ack(invalid);
    if (!canRunCommand()) return ack(TOO_FAST);
    ack(cities.assignJob(socket.data.cityId, parsed.data));
  });

  socket.on('city:sendToWork', (payload, ack) => {
    const parsed = sendToWorkPayloadSchema.safeParse(payload);
    if (!parsed.success || !socket.data.cityId) return ack(invalid);
    if (!canRunCommand()) return ack(TOO_FAST);
    ack(cities.sendToWork(socket.data.cityId, parsed.data));
  });

  socket.on('city:touchTree', (payload, ack) => {
    const parsed = touchTreePayloadSchema.safeParse(payload);
    if (!parsed.success || !socket.data.cityId) return ack(invalid);
    if (!canRunCommand()) return ack(TOO_FAST);
    ack(cities.touchTree(socket.data.cityId, parsed.data));
  });
});

// Ao receber Ctrl+C (SIGINT) ou o sinal de desligar (SIGTERM),
// salva tudo antes de sair.
let shuttingDown = false;
/** Salva todas as cidades, fecha conexões e encerra o processo. Roda uma vez só. */
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  app.log.info(`${signal} recebido: salvando cidades...`);
  await cities.stop();
  io.disconnectSockets(true);
  await app.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

cities.start();
await app.listen({ port: Number(process.env.PORT ?? 3000), host: '0.0.0.0' });
