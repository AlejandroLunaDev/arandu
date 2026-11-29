import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../core/config/env.js';
import { AuthRepository } from './auth.repository.js';

/** Tells the owner, in their Discord channel, that a new Google account was made. Never holds up or fails a sign-in. */
@Injectable()
export class SignupNotifier {
  private readonly logger = new Logger(SignupNotifier.name);
  private readonly url: string | undefined;

  constructor(
    config: ConfigService<Env, true>,
    private readonly repository: AuthRepository,
  ) {
    this.url = config.get('SIGNUP_NOTIFY_URL', { infer: true });
  }

  /** Resolves once sent or given up on; the caller does not wait for it. */
  async notify(name: string | null): Promise<void> {
    if (!this.url) return;
    try {
      const total = await this.repository.countGoogleUsers();
      const response = await fetch(this.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          content: `Nova conta com Google: ${name ?? 'sem nome'} · ${total} no total`,
          // A name like "@everyone" must not ping the channel.
          allowed_mentions: { parse: [] },
        }),
        signal: AbortSignal.timeout(5_000),
      });
      if (!response.ok) throw new Error(`Discord answered ${response.status}`);
    } catch (error) {
      this.logger.warn(`Sign-up notice not sent: ${String(error)}`);
    }
  }
}
