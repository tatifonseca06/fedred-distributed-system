import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { config } from './config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  await app.listen(config.port);
  console.log(`Nodo Federado ${config.orgSlug}/${config.nodeId} escuchando en :${config.port}`);
}
bootstrap();
