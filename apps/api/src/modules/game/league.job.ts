import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { GameRepository } from './game.repository.js';

/** How often the league job runs: UptimeRobot keeps the free Render instance awake (ADR-0003). */
const EVERY_MS = 5 * 60_000;

/**
 * Plays the league NPCs (#176, #178): every few minutes each NPC plays the lessons that close the gap to its target. It
 * runs inside the API because a Render cron job has no free plan; a missed run is caught up by the next.
 */
@Injectable()
export class LeagueJob implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(LeagueJob.name);
  private timer?: ReturnType<typeof setInterval>;

  constructor(private readonly game: GameRepository) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.run(), EVERY_MS);
    // A pending run never keeps the process alive (tests, evals, shutdown).
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async run(): Promise<void> {
    try {
      await this.game.playNpcs();
    } catch (error) {
      this.logger.warn(`League job failed: ${String(error)}`);
    }
  }
}
