// Validação em tempo de execução, SÓ para o servidor.
//
// Fica fora do index.ts de propósito: se o navegador importasse este arquivo,
// o zod inteiro iria junto no pacote JS, e isso pesa para baixar e interpretar
// em máquina fraca. O navegador não precisa validar o que ele mesmo envia.
//
// `satisfies z.ZodType<...>` liga cada schema ao seu tipo em protocol.ts:
// se um mudar e o outro não, o TypeScript acusa o erro.

import { z } from 'zod';
import { BUILDING_TYPES } from './city';
import type { BuildPayload, DemolishPayload, JoinPayload } from './protocol';

/** Valida o `city:join`: o id precisa ser um UUID ou null. */
export const joinPayloadSchema = z.object({
  cityId: z.uuid().nullable(),
}) satisfies z.ZodType<JoinPayload>;

/** Valida o `city:build`: coordenadas inteiras e um tipo de construção existente. */
export const buildPayloadSchema = z.object({
  x: z.number().int(),
  y: z.number().int(),
  building: z.enum(BUILDING_TYPES),
}) satisfies z.ZodType<BuildPayload>;

/** Valida o `city:demolish`: coordenadas inteiras. */
export const demolishPayloadSchema = z.object({
  x: z.number().int(),
  y: z.number().int(),
}) satisfies z.ZodType<DemolishPayload>;
