// Configuração do Prisma 7: onde estão o schema e as migrations, e a URL do
// banco (lida do .env). No Prisma 7 a URL saiu do schema.prisma e veio para cá.

import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: env('DATABASE_URL') },
});
