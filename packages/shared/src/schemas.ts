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
import type { AssignJobPayload, BuildPayload, DemolishPayload, JoinPayload, SendToWorkPayload, TouchTreePayload } from './protocol';
import { JOB_TYPES } from './residents';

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

/** Valida o `city:assignJob`: um id de morador e uma função existente. */
export const assignJobPayloadSchema = z.object({
  residentId: z.number().int().nonnegative(),
  job: z.enum(JOB_TYPES),
}) satisfies z.ZodType<AssignJobPayload>;

/** Valida o `city:sendToWork`: um id de morador e coordenadas inteiras. */
export const sendToWorkPayloadSchema = z.object({
  residentId: z.number().int().nonnegative(),
  x: z.number().int(),
  y: z.number().int(),
}) satisfies z.ZodType<SendToWorkPayload>;

/** Valida o `city:touchTree`: coordenadas inteiras. */
export const touchTreePayloadSchema = z.object({
  x: z.number().int(),
  y: z.number().int(),
}) satisfies z.ZodType<TouchTreePayload>;
