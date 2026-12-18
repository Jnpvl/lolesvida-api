import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { EnvValidationError, loadAppEnv } from './config/env';

async function bootstrap() {
  let appEnv;
  try {
    appEnv = loadAppEnv();
  } catch (err) {
    const message =
      err instanceof EnvValidationError
        ? err.message
        : `Env validation failed: ${String(err)}`;
    console.error(message);
    process.exit(1);
  }

  const app = await NestFactory.create(AppModule);
  app.enableCors({
    origin: appEnv.corsOrigins,
    credentials: true,
  });
  await app.listen(appEnv.port);
  console.log(
    `Backend listening on http://localhost:${appEnv.port} (CORS: ${appEnv.corsOrigins.join(', ')})`,
  );
}
bootstrap();
