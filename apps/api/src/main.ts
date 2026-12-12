import { ConsoleLogger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import type { Env } from './core/config/env.js';

async function bootstrap() {
  const production = process.env.NODE_ENV === 'production';
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    // Colored, readable lines in development; one JSON object per line in production, for the log collector.
    logger: new ConsoleLogger({
      prefix: 'Arandu',
      timestamp: !production,
      colors: !production,
      json: production,
    }),
  });
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  // Browsers call only the landing's books (GET): everything else goes through the web's Next server, which holds
  // the tokens (AuthGuard refuses a call without its internal secret).
  app.enableCors({
    origin: config.get('CORS_ORIGINS', { infer: true }),
    methods: ['GET'],
    allowedHeaders: [],
    maxAge: 600,
  });
  // The largest valid body is a profile or a 2000-character message: anything bigger is refused before parsing.
  app.useBodyParser('json', { limit: '20kb' });
  // A JSON API: no framework banner, no MIME sniffing, never framed, no referrer leaked.
  app.disable('x-powered-by');
  app.use((_req: unknown, res: { setHeader(name: string, value: string): void }, next: () => void) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });
  // Render's proxy sets X-Forwarded-For: trust its first hop, so rate limits see the client's IP, not the proxy's.
  app.set('trust proxy', 1);
  // Closes the database pool on SIGTERM (DatabaseModule.onApplicationShutdown).
  app.enableShutdownHooks();
  await app.listen(config.get('PORT', { infer: true }));
}
await bootstrap();
