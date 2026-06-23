import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Transport, MicroserviceOptions } from '@nestjs/microservices';

export async function bootstrapService(
  module: any,
  options: {
    name: string;
    port: number;
    globalPrefix?: string;
    rabbitmqQueue?: string;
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

  if (options.rabbitmqQueue) {
    app.connectMicroservice<MicroserviceOptions>({
      transport: Transport.RMQ,
      options: {
        urls: [process.env.RABBITMQ_URL || 'amqp://localhost:5672'],
        queue: options.rabbitmqQueue,
        queueOptions: {
          durable: false,
        },
      },
    });
    await app.startAllMicroservices();
    console.log(`${options.name} connected to RabbitMQ queue: ${options.rabbitmqQueue}`);
  }

  await app.listen(options.port, '0.0.0.0');
  console.log(`${options.name} listening on http://localhost:${options.port}`);
}
