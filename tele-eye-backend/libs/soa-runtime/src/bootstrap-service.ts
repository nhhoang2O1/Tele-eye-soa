import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

export async function bootstrapService(
  module: any,
  options: {
    name: string;
    port: number;
    globalPrefix?: string;
  },
) {
  const app = await NestFactory.create(module);

  if (options.globalPrefix) {
    app.setGlobalPrefix(options.globalPrefix);
  }

  app.enableCors({
    origin: 'http://localhost:3000',
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  await app.listen(options.port);
  console.log(`${options.name} listening on http://localhost:${options.port}`);
}
