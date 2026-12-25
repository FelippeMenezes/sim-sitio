// Cria o cliente do Prisma, único para todo o servidor. O Prisma 7 conversa
// com o Postgres por um "adapter" (driver `pg`) em vez de um binário próprio.

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL não definida. Copie apps/server/.env.example para .env.');
}

/** Cliente do banco. Só o cityRepository.ts deve usá-lo. */
export const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
