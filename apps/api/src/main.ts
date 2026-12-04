import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Logger } from 'nestjs-pino';

import { AppModule } from './app.module.js';
import { oSalir } from './common/arranque.js';
import { montarOpenApi } from './common/openapi.js';
import { configurarApp } from './configurar-app.js';
import { ConfigService } from './config/config.service.js';


const app = await oSalir(() =>
  NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true, bodyParser: false, abortOnError: false }),
);
app.useLogger(app.get(Logger));
// Las respuestas son datos en vivo: sin ETag el navegador no revalida ni devuelve 304
// (que el cliente Axios trataría como error al no estar en el rango 2xx).
app.disable('etag');
configurarApp(app);
if (!app.get(ConfigService).esProduccion) montarOpenApi(app);
app.enableShutdownHooks();
await app.listen(app.get(ConfigService).get('PORT'));
