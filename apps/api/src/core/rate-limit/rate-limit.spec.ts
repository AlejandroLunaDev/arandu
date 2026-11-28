import {
  type CanActivate,
  Controller,
  type ExecutionContext,
  Get,
  type INestApplication,
} from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AllExceptionsFilter } from '../http/all-exceptions.filter.js';
import { RateLimitModule } from './rate-limit.module.js';
import { AuthController } from '../../modules/auth/auth.controller.js';
import { CareerChatController } from '../../modules/career-chat/career-chat.controller.js';
import { GameController } from '../../modules/game/game.controller.js';
import { HomeController } from '../../modules/home/home.controller.js';
import { JourneyController } from '../../modules/journey/journey.controller.js';
import { MemoryController } from '../../modules/memory/memory.controller.js';
import { PathsController } from '../../modules/paths/paths.controller.js';
import { ProgressController } from '../../modules/progress/progress.controller.js';

/** Stands in for AuthGuard with a fake token verifier: the bearer token is the user id. */
class FakeAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    req.userId = req.headers.authorization?.split(' ')[1];
    return true;
  }
}

@Controller('ping')
class PingController {
  @Get()
  ping() {
    return 'pong';
  }
}

describe('Rate limit', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [RateLimitModule],
      controllers: [PingController],
      providers: [
        // The same order as AppModule: who the person is, then how often they may call.
        { provide: APP_GUARD, useClass: FakeAuthGuard },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(() => app.close());

  const ping = (user: string) =>
    request(app.getHttpServer())
      .get('/ping')
      .set('Authorization', `Bearer ${user}`);

  it('answers 429 on the 21st request of a person in a minute, and only for that person', async () => {
    for (let i = 0; i < 20; i++) await ping('ana').expect(200);

    const res = await ping('ana').expect(429);

    expect(res.body).toEqual({
      error: {
        statusCode: 429,
        code: 'too_many_requests',
        message: 'Too many messages, take a short break and try again',
      },
    });
    await ping('bia').expect(200);
  });
});

// THROTTLER:SKIP<name> is what @SkipThrottle({ burst: true, daily: true }) sets on a handler.
const skipped = (controller: { prototype: object }, method: string) => {
  const handler = Object.getOwnPropertyDescriptor(controller.prototype, method)
    ?.value as object;
  return ['burst', 'daily'].every(
    (name) => Reflect.getMetadata(`THROTTLER:SKIP${name}`, handler) === true,
  );
};

type Route = [string, { prototype: object }, string];

describe('Which routes count', () => {
  it.each<Route>([
    ['GET /me', ProgressController, 'home'],
    ['GET /me/experiences', ProgressController, 'experiences'],
    ['GET /me/books/:id', ProgressController, 'book'],
    ['GET /me/league', GameController, 'league'],
    ['GET /me/season', GameController, 'season'],
    ['GET /me/caixas', GameController, 'caixas'],
    ['GET /me/summary', GameController, 'summary'],
    ['GET /me/shop', GameController, 'shop'],
    ['GET /me/wardrobe', GameController, 'wardrobe'],
    ['GET /me/journey', JourneyController, 'read'],
    ['GET /arandu/memory', MemoryController, 'read'],
    ['GET /arandu/memory/conversations', MemoryController, 'conversations'],
    ['GET /auth/me', AuthController, 'me'],
  ])('a read of the person is never throttled: %s', (_, controller, method) => {
    expect(skipped(controller, method)).toBe(true);
  });

  it.each<Route>([
    ['POST /arandu/chat', CareerChatController, 'answer'],
    ['POST /arandu/home', HomeController, 'answer'],
    ['POST /chapters/:id/:topic/ask', PathsController, 'ask'],
    ['POST /chapters/:id/:topic/explain', PathsController, 'explain'],
    // It writes the book's closing with the model the first time.
    ['GET /me/books/:id/reflection', ProgressController, 'reflection'],
  ])('a model call still counts: %s', (_, controller, method) => {
    expect(skipped(controller, method)).toBe(false);
  });
});
