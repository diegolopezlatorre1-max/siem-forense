# 16 · Guía de modificaciones en vivo (exposición)

Qué tocar, en qué orden y cómo hacer que se vea en la web. Todo está comprobado contra el código actual.

---

## 0. Antes de empezar (una vez por sesión)

| Dónde | Comando | Para qué |
| --- | --- | --- |
| VM Ubuntu | `bash /media/sf_SIEM-forense/scripts/dev-vm.sh` | Levanta la API, que se recarga sola al guardar |
| VM Ubuntu | `bash /media/sf_SIEM-forense/scripts/dev-vm.sh logs -f api` | Ver si la API recompiló o dio error |
| PC | `pnpm --filter web dev` | Levanta la web, que se recarga sola al guardar |
| Navegador | `http://localhost:5173` | La web **con tus cambios** (no uses `192.168.56.101`) |

---

## 1. El mapa: las únicas carpetas que vas a tocar

```
packages/shared/src/auth.ts                      ← (A) LAS REGLAS: qué campos hay y qué valores valen
apps/api/src/database/migrations/                ← (B) LA BASE: crear/quitar columnas
apps/api/src/database/opciones.ts                ← (B) registrar cada migración nueva
apps/api/src/modules/auth/usuario.entity.ts      ← (C) la tabla usuarios vista desde el código
apps/api/src/modules/auth/usuarios.repository.ts ← (C) qué datos se guardan al crear
apps/api/src/modules/users/users.controller.ts   ← (D) LA API: qué recibe y qué devuelve /users
apps/web/src/views/UsuariosView.vue              ← (E) LA PANTALLA: formulario, mensajes y tabla
```

**Regla de oro:** las condiciones (edad mínima, largo de la contraseña, formato…) se escriben
**una sola vez** en `packages/shared/src/auth.ts`, y las usan **a la vez** la web y la API. Si
cambias una condición ahí, cambian las dos.

### Qué hacer después de guardar, según el archivo

| Archivo que cambiaste | En la VM | En el PC |
| --- | --- | --- |
| `apps/web/...` (pantalla) | nada | nada (se recarga solo) |
| `apps/api/src/...` (API) | nada (se recarga solo) | nada |
| `packages/shared/...` (reglas) | `bash /media/sf_SIEM-forense/scripts/dev-vm.sh restart api worker` | `pnpm --filter @siem/shared build` |
| Migración nueva | `bash /media/sf_SIEM-forense/scripts/dev-vm.sh run --rm migrate` y luego `restart api worker` | nada |

> Si tras `pnpm --filter @siem/shared build` la web no cambia: `Ctrl+C` en la terminal de
> `pnpm --filter web dev`, vuelve a lanzarlo y refresca el navegador con `F5`.

---

## 2. TIPO 1 · Cambiar una condición de inscripción (sin tocar la base)

Solo dos archivos: **(A) la regla** y **(E) el mensaje**.

### 2.1 Ejemplo: edad mínima 18 → 21

**Paso 1.** `packages/shared/src/auth.ts`, línea `export const EDAD_MINIMA = 18;`:
```ts
export const EDAD_MINIMA = 21;
```
Nada más: el formulario muestra «edad (mín. 21)» y el mensaje de error usa esta misma constante.

**Paso 2.** Aplicar: PC `pnpm --filter @siem/shared build` · VM `dev-vm.sh restart api worker`.

**Prueba:** crear un usuario con edad 20 → «Debe tener 21 años o más para registrarse.»

### 2.2 Ejemplo: contraseña mínima 8 → 10

**Paso 1.** `packages/shared/src/auth.ts`, dentro de `CrearUsuarioSchema`:
```ts
clave: z.string().min(10).max(200),        // antes: .min(8)
```

**Paso 2.** `apps/web/src/views/UsuariosView.vue`. El texto «8» está escrito a mano en 3 sitios;
cámbialo en los 3:
```ts
errorLocal.value = 'La contraseña debe tener al menos 10 caracteres.';   // en la función crear()
```
```vue
contraseña (mín. 10)          <!-- en el <label> de la contraseña -->
minlength="10"                <!-- en el <input> de la contraseña -->
```

**Paso 3.** Aplicar (ver la tabla de la sección 1: has tocado `shared`).

### 2.3 Ejemplo: el nombre de usuario solo puede llevar letras, números y _

**Paso 1.** `packages/shared/src/auth.ts`, dentro de `CrearUsuarioSchema`:
```ts
usuario: z.string().min(1).max(60).regex(/^[a-zA-Z0-9_]+$/),
```
**Paso 2.** `UsuariosView.vue`, en `crear()`, el último `else` (es el mensaje de cuando falla `usuario`):
```ts
errorLocal.value = 'El usuario solo puede tener letras, números y _ (máx. 60).';
```
**Paso 3.** Aplicar (has tocado `shared`).

### Dónde se decide cada mensaje de error (en `UsuariosView.vue`, función `crear()`)

```ts
const campos = datos.error.issues.map((i) => i.path[0]);   // qué campos fallaron
if (campos.includes('edad')) {
  errorLocal.value = `Debe tener ${EDAD_MINIMA} años o más para registrarse.`;
} else if (campos.includes('clave')) {
  errorLocal.value = 'La contraseña debe tener al menos 8 caracteres.';
} else {
  errorLocal.value = 'Revise el nombre de usuario (1 a 60 caracteres).';
}
```
Una condición nueva sobre un campo = un `else if (campos.includes('<campo>'))` con su mensaje.

> **Ojo:** la `edad` **solo se valida, no se guarda** en la base. Si te piden *guardarla* o
> *mostrarla en la tabla*, es el TIPO 2.

---

## 3. TIPO 2 · Agregar un campo nuevo que se guarda y se ve en la tabla

Ejemplo: **correo** del usuario. Son 9 pasos, siempre en este orden: **reglas → base → API →
pantalla**. (Comprobado: compila y pasan todas las pruebas.)

### Paso 1 · Reglas — `packages/shared/src/auth.ts`

a) En `UsuarioPublicoSchema` (lo que la API **devuelve**):
```ts
export const UsuarioPublicoSchema = z.object({
  id: z.number().int(),
  usuario: z.string(),
  rol: RolSchema,
  correo: z.string().nullable().optional(),    // ← NUEVO (null para usuarios antiguos)
});
```
b) En `CrearUsuarioSchema` (lo que la API **acepta** al crear):
```ts
    edad: z.number().int().min(EDAD_MINIMA).max(100),
    correo: z.email().max(120),                  // ← NUEVO (obligatorio y con formato de correo)
```

### Paso 2 · Base — crear la migración

Crear el archivo **`apps/api/src/database/migrations/1760900500000-CorreoUsuario.ts`**
(el número tiene que ser **mayor** que el de la última migración, `1760900400000`):
```ts
import type { MigrationInterface, QueryRunner } from 'typeorm';

// Campo nuevo: correo del usuario. NULL para los usuarios que ya existían.
export class CorreoUsuario1760900500000 implements MigrationInterface {
  name = 'CorreoUsuario1760900500000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE usuarios ADD COLUMN correo VARCHAR(120)`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE usuarios DROP COLUMN correo`);
  }
}
```

### Paso 3 · Base — registrar la migración en `apps/api/src/database/opciones.ts`

**Si te saltas este paso, la migración nunca se ejecuta.**
```ts
import { FlujoAlertas1760900400000 } from './migrations/1760900400000-FlujoAlertas.js';
import { CorreoUsuario1760900500000 } from './migrations/1760900500000-CorreoUsuario.js';   // ← NUEVO
...
export const MIGRACIONES = [
  ...
  FlujoAlertas1760900400000,
  CorreoUsuario1760900500000,                                                             // ← NUEVO
];
```
(El import termina en `.js` aunque el archivo sea `.ts`: es así en todo el proyecto.)

### Paso 4 · API — `apps/api/src/modules/auth/usuario.entity.ts`

Debajo de `rol: Rol;`:
```ts
  @Column({ type: 'varchar', length: 120, nullable: true })
  correo: string | null;
```

### Paso 5 · API — `apps/api/src/modules/auth/usuarios.repository.ts`

En la interfaz `NuevoUsuario` (los datos que se guardan al crear):
```ts
export interface NuevoUsuario {
  usuario: string;
  clave_hash: string;
  rol: UsuarioEntity['rol'];
  correo: string;              // ← NUEVO
}
```

### Paso 6 · API — `apps/api/src/modules/users/users.controller.ts`

a) La función `publico` (lo que se devuelve de cada usuario):
```ts
const publico = (u: UsuarioEntity): UsuarioPublico => ({ id: u.id, usuario: u.usuario, rol: u.rol, correo: u.correo });
```
b) En el método `crear`, pasar el campo al guardar:
```ts
const u = await this.usuarios.crear({ usuario: dto.usuario, clave_hash: await hash(dto.clave), rol: dto.rol, correo: dto.correo });
```

### Paso 7 · Pantalla — `apps/web/src/views/UsuariosView.vue`

a) En `<script setup>`, junto a los otros `ref`:
```ts
const edad = ref<number | null>(null);
const correo = ref('');                         // ← NUEVO
```
b) En `crear()`, dentro de `CrearUsuarioSchema.safeParse({ ... })`:
```ts
    edad: edad.value,
    correo: correo.value.trim(),                // ← NUEVO
```
c) En `crear()`, el mensaje de error (antes del `else if` de `clave`):
```ts
    } else if (campos.includes('correo')) {
      errorLocal.value = 'Escriba un correo válido (ejemplo: ana@empresa.com).';
    } else if (campos.includes('clave')) {
```
d) En `crear()`, vaciar el campo después de crear (junto a `edad.value = null;`):
```ts
    correo.value = '';
```
e) En el `<template>`, en el formulario, **antes** del `<label>` de `rol`:
```vue
        <label>
          correo
          <input
            v-model="correo"
            type="email"
            maxlength="120"
            required
          >
        </label>
```
f) En la tabla, una cabecera y una celda nuevas (antes de las de `rol`):
```vue
            <th>correo</th>
```
```vue
            <td>{{ u.correo ?? '—' }}</td>
```
g) En la fila «Sin usuarios», sumar 1 al `colspan` (hay una columna más): `colspan="4"` → `colspan="5"`.

### Paso 8 · Pruebas — añadir el campo donde se crean usuarios de ejemplo

Si no, `typecheck`/`test` fallan porque ahora `correo` es obligatorio:

| Archivo | Cambio |
| --- | --- |
| `packages/shared/src/auth.spec.ts` | `const base = { usuario: 'ana', clave: 'una-clave-larga', rol: 'analista', correo: 'ana@siem.local' };` |
| `apps/web/src/stores/users.spec.ts` | en las dos llamadas `store.crear({ ... edad: 30 })` añadir `, correo: 'prueba@siem.local'` |
| `apps/api/test/rbac.e2e-spec.ts` | en los dos `.send({ ... edad: 25 })` / `edad: 17` añadir `, correo: 'x@siem.local'` |

### Paso 9 · Aplicar y ver

```powershell
# PC
pnpm --filter @siem/shared build
```
```bash
# VM (en este orden: primero la columna, luego reiniciar la API)
bash /media/sf_SIEM-forense/scripts/dev-vm.sh run --rm migrate
bash /media/sf_SIEM-forense/scripts/dev-vm.sh restart api worker
```
En la web: **Usuarios** → aparece el campo **correo** en el formulario y la columna **correo** en
la tabla (los usuarios antiguos muestran «—»).

**Comprobar la columna en la base** (VM):
```bash
cd ~/siem-forense && source .env
docker exec siem-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -P pager=off -c "\d usuarios"
```

### Variantes del TIPO 2 (mismos 9 pasos, cambia solo el tipo)

| Campo | Paso 1 (regla) | Paso 2 (SQL) | Paso 4 (entidad) |
| --- | --- | --- | --- |
| Texto (nombre completo) | `nombre: z.string().min(1).max(100)` | `ADD COLUMN nombre VARCHAR(100)` | `@Column({ type: 'varchar', length: 100, nullable: true }) nombre: string \| null;` |
| Número (edad guardada) | ya existe `edad` en `CrearUsuarioSchema` | `ADD COLUMN edad INTEGER` | `@Column({ type: 'int', nullable: true }) edad: number \| null;` |
| Lista cerrada (área) | `area: z.enum(['soc', 'redes', 'soporte'])` | `ADD COLUMN area VARCHAR(20)` | `@Column({ type: 'varchar', length: 20, nullable: true }) area: string \| null;` |

Para la lista cerrada, en el formulario se usa un `<select>` igual que el de `rol`:
```vue
<select v-model="area">
  <option value="soc">soc</option>
  <option value="redes">redes</option>
  <option value="soporte">soporte</option>
</select>
```

---

## 4. TIPO 3 · Quitar algo

### 4.1 Quitar un campo del formulario que solo se valida (ej.: `edad`)

Es el TIPO 1 al revés, sin base de datos:
1. `packages/shared/src/auth.ts`: borrar la línea `edad: ...` de `CrearUsuarioSchema`.
2. `UsuariosView.vue`: borrar el `ref` `edad`, la línea `edad: edad.value` del `safeParse`, el
   `if (campos.includes('edad'))` (deja el siguiente como `if`), el `edad.value = null;` y el
   `<label>` de edad del formulario. Quitar `EDAD_MINIMA` del `import` si ya no se usa.
3. Pruebas: quitar `edad` de `users.spec.ts`, `rbac.e2e-spec.ts` y el bloque de edad de `auth.spec.ts`.
4. Aplicar (has tocado `shared`).

### 4.2 Quitar un campo que se guarda en la base

Los 9 pasos del TIPO 2 al revés. **Nunca se borra ni se edita una migración ya aplicada**: se crea
una **nueva** con el número siguiente:
```ts
await q.query(`ALTER TABLE usuarios DROP COLUMN correo`);          // en up()
await q.query(`ALTER TABLE usuarios ADD COLUMN correo VARCHAR(120)`); // en down()
```

### 4.3 Quitar un botón o una columna de la pantalla

Solo `apps/web/src/views/<Pantalla>View.vue`: borrar el `<button>` (o el `<th>` + su `<td>`, y
restar 1 al `colspan`). Si el botón llamaba a una función que ya nadie usa, borrarla también del
`<script setup>`. **Ojo:** quitar el botón no quita el permiso; para impedirlo de verdad hay que
quitar el endpoint en el `*.controller.ts` del backend.

### 4.4 Mostrar algo solo a un rol

En la pantalla, con `v-if` sobre el rol de quien ha iniciado sesión:
```vue
<button v-if="auth.rol === 'admin'">…</button>
```
Y en el backend, el permiso real está en el decorador del endpoint:
```ts
@Roles('admin')                 // solo admin
@Roles('admin', 'analista')     // admin y analista
```

---

## 5. Comprobar antes de decir «listo»

```powershell
pnpm --filter api typecheck
pnpm --filter web typecheck
```
Si no sale ningún `error TS…`, compila. Para las pruebas: `pnpm --filter api test`, `pnpm --filter web test`
y `pnpm --filter @siem/shared test`.

## 6. Errores típicos y su arreglo

| Lo que ves | Causa | Arreglo |
| --- | --- | --- |
| La web no muestra el cambio de `shared` | La web usa el `shared` compilado | PC: `pnpm --filter @siem/shared build` (y si no, reiniciar `pnpm --filter web dev`) |
| La API rechaza algo que la web acepta (o al revés) | La API sigue con el `shared` viejo | VM: `dev-vm.sh restart api worker` |
| `column "correo" does not exist` en los logs de la API | No se ejecutó la migración | VM: `dev-vm.sh run --rm migrate` y `restart api worker` |
| La migración no hace nada | No está registrada en `opciones.ts` | Paso 3 del TIPO 2 |
| `Property 'x' does not exist` | Usas una variable que no declaraste | Declararla (`ref`, o en el `v-for`: `(u, i) in lista`) |
| `Property 'correo' is missing` en un `.spec.ts` | Campo nuevo obligatorio | Paso 8 del TIPO 2 |
| `400 Bad Request` al crear | El `safeParse` de la web y el de la API no coinciden | Mismo `shared` en los dos lados (las dos primeras filas) |
| La tabla se descuadra | El `colspan` no coincide con el nº de columnas | Ajustar `colspan` |
