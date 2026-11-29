import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../core/config/env.js';
import type { AuthRepository } from './auth.repository.js';
import { SignupNotifier } from './signup-notifier.js';

const URL = 'https://discord.com/api/webhooks/1/secret';

describe('SignupNotifier', () => {
  const fetchMock = vi.fn();
  const repository = { countGoogleUsers: vi.fn() };
  const notifier = (url: string | undefined) =>
    new SignupNotifier(
      { get: () => url } as unknown as ConfigService<Env, true>,
      repository as unknown as AuthRepository,
    );

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock.mockReset());
    repository.countGoogleUsers.mockReset().mockResolvedValue(4);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sends nothing without a webhook', async () => {
    await notifier(undefined).notify('Ana');

    expect(fetchMock).not.toHaveBeenCalled();
    expect(repository.countGoogleUsers).not.toHaveBeenCalled();
  });

  it('posts the name and the total to the webhook, pinging no one', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await notifier(URL).notify('@everyone');

    expect(fetchMock).toHaveBeenCalledWith(
      URL,
      expect.objectContaining({ method: 'POST' }),
    );
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string) as unknown;
    expect(body).toEqual({
      content: 'Nova conta com Google: @everyone · 4 no total',
      allowed_mentions: { parse: [] },
    });
  });

  it('never throws when Discord refuses or is unreachable', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
    await expect(notifier(URL).notify(null)).resolves.toBeUndefined();

    fetchMock.mockRejectedValueOnce(new Error('offline'));
    await expect(notifier(URL).notify(null)).resolves.toBeUndefined();
  });
});
