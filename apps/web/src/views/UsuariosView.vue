<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { CrearUsuarioSchema, type Rol, RolSchema } from '@siem/shared';
// import { EDAD_MINIMA } from '@siem/shared';

import AvisoError from '../components/AvisoError.vue';
import EstadoVacio from '../components/EstadoVacio.vue';
import IndicadorCarga from '../components/IndicadorCarga.vue';
import { useAuthStore } from '../stores/auth.js';
import { useUsersStore } from '../stores/users.js';

const users = useUsersStore();
const auth = useAuthStore();

const roles = RolSchema.options;
const QUE_PUEDE: Record<Rol, string> = {
  admin: 'todo, incluida esta pantalla',
  analista: 'ver eventos y alertas, y tomar y cerrar sus alertas',
  auditor: 'ver eventos y alertas, y verificar la cadena (solo lectura)',
};

const usuario = ref('');
const clave = ref('');
// const phoneNumber = ref('');
const rol = ref<Rol>('analista');
const aviso = ref<string | null>(null);
const errorLocal = ref<string | null>(null);
// const codigoEmpleado = ref('');
// const personaAsignada = ref<string | null>(null);
// const edad = ref<number | null>(null);
// const email = ref<string | null>(null);

async function crear(): Promise<void> {
  aviso.value = null;
  errorLocal.value = null;

  // Regla SOLO del frontend: el backend permite 15, la web solo 10.
  // if (edad.value !== null && edad.value < 18) {
  //   alert("La edad debe ser mayor a 18");
  // }

  const datos = CrearUsuarioSchema.safeParse({
    usuario: usuario.value.trim(),
    clave: clave.value,
    rol: rol.value,
    // codigoEmpleado: codigoEmpleado.value,
    // phoneNumber: phoneNumber.value.trim(),
    // personaAsignada: personaAsignada.value
    // edad: edad.value,
    // email: email.value
  });

  if (!datos.success) {
    const campos = datos.error.issues.map((i) => i.path[0]);
    // Cada línea revisa un campo. Si fallan varios, gana la ÚLTIMA que coincida.
    let mensaje = 'Revise el nombre de usuario (1 a 60 caracteres).';
    if (campos.includes('clave')) mensaje = 'La contraseña debe tener al menos 8 caracteres.';
    // if (campos.includes('codigoEmpleado')) mensaje = 'El codigo del empleado esta mal';
    // if (campos.includes('phoneNumber')) mensaje = 'El numero de telefono esta mal.';
    // if (campos.includes('personaAsignada')) mensaje = 'la persona asignada debe tener al menos 10 y maximo 15 caracteres.';
    // if (campos.includes('edad')) mensaje = 'La edad esta mal.';
    // if (campos.includes('email')) mensaje = 'El email esta mal'
    errorLocal.value = mensaje;
    return;
  }
  const creado = await users.crear(datos.data);
  if (creado !== null) {
    aviso.value = `Usuario «${creado.usuario}» creado con rol ${creado.rol}.`;
    usuario.value = '';
    clave.value = '';
    // codigoEmpleado.value = '';
    // phoneNumber.value = '';
    // personaAsignada.value = null;
    // edad.value = null;
    // email.value = '';
  }
}

// Borrar: no se ofrece para uno mismo (el backend también lo impide, igual que borrar al último admin).
const avisoBorrar = ref<string | null>(null);

async function borrar(id: number, nombre: string): Promise<void> {
  avisoBorrar.value = null;
  if (!window.confirm(`¿Borrar al usuario «${nombre}»? Se cerrarán sus sesiones y sus alertas quedarán sin asignar. No se puede deshacer.`)) return;
  if (await users.borrar(id)) avisoBorrar.value = `Usuario «${nombre}» borrado.`;
}

function mensajeErrorBorrar(): string {
  const p = users.errorBorrar;
  if (!p) return '';
  if (p.status === 404) return 'Ese usuario ya no existe. Recarga la página.';
  return p.detail ?? p.title;
}

onMounted(() => {
  void users.cargar();
});
</script>

<template>
  <main class="pagina estrecha">
    <header class="cabecera-pagina">
      <h1>Usuarios</h1>
      <p>{{ users.lista.length }} usuarios</p>
    </header>

    <section class="tarjeta panel">
      <h2>Nuevo usuario</h2>
      <form
        class="formulario"
        @submit.prevent="crear"
      >
        <label>
          usuario
          <input
            v-model="usuario"
            autocomplete="off"
            maxlength="60"
            required
          >
        </label>
        <!-- [CODIGOEMPLEADO] quita esta línea y la que cierra con "fin CODIGOEMPLEADO" para que aparezca
        <label>
          codigo Empleado
          <input
            v-model="codigoEmpleado"
            autocomplete="off"
            minlength="8"
            maxlength="8"
            required
            @input="codigoEmpleado = codigoEmpleado.replace(/\s/g, '').toUpperCase()"
          >
        </label>
        fin CODIGOEMPLEADO -->
        <!-- [APODO] quita esta línea y la que cierra con "fin APODO" para que aparezca
        <label>
          apodo
          <input
            v-model="apodo"
            autocomplete="off"
            maxlength="60"
            required
          >
        </label>
        fin APODO -->
        <!-- [EMAIL] quita esta línea y la que cierra con "fin EMAIL" para que aparezca
        <label>
          email
          <input
            v-model="email"
            minlength="5"
            required
          >
        </label>
        fin EMAIL -->
        <label>
          contraseña (mín. 8)
          <input
            v-model="clave"
            type="password"
            autocomplete="new-password"
            minlength="8"
            required
          >
        </label>
        <!-- [PHONENUMBER] quita esta línea y la que cierra con "fin PHONENUMBER" para que aparezca
        <label>
          phoneNumber (mín. 10)
          <input
            v-model="phoneNumber"
            minlength="10"
            maxlength="10"
            required
            @input="phoneNumber = phoneNumber.replace(/\D/g, '')"
          >
        </label>
        fin PHONENUMBER -->
        <!-- [EDAD] quita esta línea y la que cierra con "fin EDAD" para que aparezca
        <label>
          edad
          <input
            v-model="edad"
            type="number"
            autocomplete="off"
            min="0"
            max="120"
            required
          >
        </label>
        fin EDAD -->
        <!-- PERSONA ASIGNADA
        <label>
          persona Asignada
          <input
            v-model="personaAsignada"
            type="string"
            autocomplete="off"
            min="5"
            max="15"
            required
          >
        </label>
        -->
        <label>
          rol
          <select v-model="rol">
            <option
              v-for="r in roles"
              :key="r"
              :value="r"
            >
              {{ r }}
            </option>
          </select>
        </label>
        <button
          type="submit"
          class="primario"
          :disabled="users.creando"
        >
          {{ users.creando ? 'Creando…' : 'Crear' }}
        </button>
      </form>
      <p class="ayuda">
        {{ rol }}: {{ QUE_PUEDE[rol] }}.
      </p>
      <AvisoError
        v-if="errorLocal"
        class="aviso-form"
      >
        {{ errorLocal }}
      </AvisoError>
      <AvisoError
        v-else-if="users.errorCrear"
        class="aviso-form"
      >
        {{ users.errorCrear.status === 409 ? 'Ese nombre de usuario ya existe.' : (users.errorCrear.detail ?? users.errorCrear.title) }}
      </AvisoError>
      <p
        v-else-if="aviso"
        class="aviso ok"
        role="status"
      >
        {{ aviso }}
      </p>
    </section>

    <AvisoError
      v-if="users.errorBorrar"
      class="aviso-borrar"
    >
      {{ mensajeErrorBorrar() }}
    </AvisoError>
    <p
      v-else-if="avisoBorrar"
      class="aviso ok aviso-borrar"
      role="status"
    >
      {{ avisoBorrar }}
    </p>

    <IndicadorCarga v-if="users.status === 'loading'" />
    <AvisoError
      v-else-if="users.status === 'error'"
      :problema="users.error"
      por-defecto="No se pudieron cargar los usuarios"
    />
    <div
      v-else
      class="panel tabla-contenedor"
      tabindex="0"
      role="region"
      aria-label="Tabla de usuarios"
    >
      <table>
        <thead>
          <tr>
            <th>n.º</th>
            <th>usuario</th>
            <th>rol</th>
            <th aria-label="acciones" />
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(u, i) in users.lista"
            :key="u.id"
          >
            <td>{{ i + 1 }}</td>
            <td>
              {{ u.usuario }}
              <span
                v-if="u.id === auth.usuario?.id"
                class="tu"
              >(tú)</span>
            </td>
            <td>
              <span
                class="chip"
                :class="`rol-${u.rol}`"
              >{{ u.rol }}</span>
            </td>
            <td class="acciones">
              <button
                v-if="u.id !== auth.usuario?.id"
                type="button"
                class="borrar"
                :disabled="users.borrando !== null"
                :aria-label="`Borrar usuario ${u.usuario}`"
                @click="borrar(u.id, u.usuario)"
              >
                {{ users.borrando === u.id ? 'Borrando…' : 'Borrar' }}
              </button>
            </td>
          </tr>
          <tr v-if="users.lista.length === 0">
            <td colspan="4">
              <EstadoVacio>Sin usuarios.</EstadoVacio>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </main>
</template>

<style scoped>
h2 {
  margin: 0 0 var(--esp-3);
}
.tarjeta {
  padding: var(--esp-4) 1.25rem;
  margin-bottom: var(--esp-5);
}
.formulario {
  display: flex;
  flex-wrap: wrap;
  gap: var(--esp-2);
  align-items: end;
}
.formulario label {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  font-size: var(--texto-xs);
  color: var(--color-texto-2);
}
.ayuda {
  margin: 0.6rem 0 0;
  font-size: 0.8rem;
  color: var(--color-texto-2);
}
/* Más específico que el margen propio de AvisoError */
.tarjeta .aviso-form {
  margin: var(--esp-3) 0 0;
}
table {
  font-size: 0.9rem;
}
.tu {
  color: var(--color-texto-3);
  font-size: 0.8rem;
}
.rol-admin {
  background: var(--color-peligro-suave);
  color: var(--color-peligro-texto);
}
.rol-analista {
  background: var(--color-primario-suave);
  color: var(--color-primario);
}
.rol-auditor {
  background: var(--color-ok-suave);
  color: var(--color-ok-texto);
}
.aviso {
  padding: var(--esp-2) 0 0;
}
.aviso-borrar {
  margin: 0 0 var(--esp-3);
}
.acciones {
  text-align: right;
}
.borrar {
  color: var(--color-peligro-texto);
  border-color: var(--color-peligro-texto);
  padding: 0.2rem 0.6rem;
  font-size: 0.8rem;
}
</style>
