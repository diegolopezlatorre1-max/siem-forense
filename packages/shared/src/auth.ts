import { z } from 'zod';

import { RolSchema } from './comunes.js';

export const LoginSchema = z
  .object({
    usuario: z.string().min(1).max(60),
    clave: z.string().min(1).max(200),
  })
  .strict();
export type Login= z.infer<typeof LoginSchema>;

export const UsuarioPublicoSchema = z.object({
  id: z.number().int(),
  usuario: z.string(),
  rol: RolSchema,
});
export type UsuarioPublico = z.infer<typeof UsuarioPublicoSchema>;

// Respuesta de GET /users.
export const ListaUsuariosSchema = z.array(UsuarioPublicoSchema);

export const LoginRespuestaSchema = z.object({
  accessToken: z.string(),
  usuario: UsuarioPublicoSchema,
});
export type LoginRespuesta = z.infer<typeof LoginRespuestaSchema>;

export const RefreshRespuestaSchema = z.object({ accessToken: z.string() });
export type RefreshRespuesta = z.infer<typeof RefreshRespuestaSchema>;

// export const EDAD_MINIMA = 18;

export const CrearUsuarioSchema = z
  .object({
    usuario: z.string().min(1).max(60),
    clave: z.string().min(8).max(200),
    rol: RolSchema,
    // codigoEmpleado: z.string().min(1).max(8).refine((v) => !v.endsWith('0000')),
    // phoneNumber: z.string().length(10).startsWith('3'),
    // phoneNumber: z.string().regex(/^3\d{9}$/),
    // personaAsignada: z.string().min(10).max(15),
    // edad: z.number().int().min(EDAD_MINIMA).max(100),
    // email: z.string().includes('@', {message: 'El email debe tener @'}).min(1).max(30),
  })
  .strict();
export type CrearUsuario = z.infer<typeof CrearUsuarioSchema>;