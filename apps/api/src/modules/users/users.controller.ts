import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  type CrearUsuario,
  CrearUsuarioSchema,
  ListaUsuariosSchema,
  ProblemSchema,
  type UsuarioPublico,
  UsuarioPublicoSchema,
} from '@siem/shared';
import { hash } from 'argon2';

import { Roles } from '../../common/auth/decoradores.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import { ConflictoError, NoEncontradoError } from '../../common/errors/dominio.js';
import { esquema } from '../../common/openapi.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import type { ClaimsAcceso } from '../auth/tokens.service.js';
import type { UsuarioEntity } from '../auth/usuario.entity.js';
import { USUARIOS_REPO, type UsuariosRepository } from '../auth/usuarios.repository.js';

const publico = (u: UsuarioEntity): UsuarioPublico => ({ id: u.id, usuario: u.usuario, rol: u.rol });

@ApiTags('usuarios')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(@Inject(USUARIOS_REPO) private readonly usuarios: UsuariosRepository) {}

  @Get()
  @Roles('admin')
  @ApiResponse({ status: 200, schema: esquema(ListaUsuariosSchema) })
  @ApiResponse({ status: 403, description: 'Solo admin', schema: esquema(ProblemSchema) })
  async listar(): Promise<UsuarioPublico[]> {
    return (await this.usuarios.listar()).map(publico);
  }

  @Post()
  @Roles('admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiBody({ schema: esquema(CrearUsuarioSchema, 'input') })
  @ApiResponse({ status: 201, schema: esquema(UsuarioPublicoSchema) })
  @ApiResponse({ status: 409, description: 'usuario repetido', schema: esquema(ProblemSchema) })
  async crear(@Body(new ZodValidationPipe(CrearUsuarioSchema)) dto: CrearUsuario): Promise<UsuarioPublico> {
    const u = await this.usuarios.crear({ usuario: dto.usuario, clave_hash: await hash(dto.clave), rol: dto.rol });
    return publico(u);
  }

  // Borra un usuario. Sus sesiones (refresh tokens) se borran en cascada y sus alertas
  // asignadas quedan sin asignar (ON DELETE SET NULL). Su access token deja de servir en
  // cuanto el guard ve que su sesión ya no existe (caché de 30 s).
  @Delete(':id')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({ status: 204, description: 'Usuario borrado' })
  @ApiResponse({ status: 404, description: 'No existe', schema: esquema(ProblemSchema) })
  @ApiResponse({ status: 409, description: 'Es uno mismo o el último admin', schema: esquema(ProblemSchema) })
  async borrar(@Param('id', ParseIntPipe) id: number, @UsuarioActual() actual: ClaimsAcceso): Promise<void> {
    if (id === actual.sub) {
      throw new ConflictoError('No puedes borrarte a ti mismo', 'Pide a otro administrador que lo haga.');
    }
    const u = await this.usuarios.buscarPorId(id);
    if (!u) throw new NoEncontradoError('Usuario no encontrado', `No existe el usuario ${id}.`);
    if (u.rol === 'admin' && (await this.usuarios.contarAdmins()) <= 1) {
      throw new ConflictoError('No se puede borrar el último administrador');
    }
    await this.usuarios.borrar(id);
  }
}
