import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const originEnv = process.env.CORS_ORIGIN ?? 'http://localhost:3002';
  const origin = originEnv.includes(',')
    ? originEnv.split(',').map((value) => value.trim()).filter(Boolean)
    : originEnv;
  app.enableCors({ origin, credentials: true });
  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);
  console.log(`Backend listening on http://localhost:${port}`);
}
bootstrap();
