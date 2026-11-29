import type { AiService } from '@nestjs/ai';
import type { MemoryRepository } from './memory.repository.js';
import { RecallService, recalledText } from './recall.service.js';

describe('RecallService', () => {
  const said = [{ text: 'odeio decorar fórmulas', day: '2026-11-25' }];
  let memory: Record<'enabled' | 'recall' | 'keep', ReturnType<typeof vi.fn>>;
  let ai: { embed: ReturnType<typeof vi.fn> };
  let service: RecallService;

  beforeEach(() => {
    memory = {
      enabled: vi.fn().mockResolvedValue(true),
      recall: vi.fn().mockResolvedValue(said),
      keep: vi.fn().mockResolvedValue(undefined),
    };
    ai = { embed: vi.fn().mockResolvedValue({ embedding: [0.1, 0.2] }) };
    service = new RecallService(
      memory as unknown as MemoryRepository,
      ai as unknown as AiService,
    );
  });

  it('searches before keeping, so a message never recalls itself', async () => {
    await expect(service.recall('u', 'e agora?')).resolves.toEqual(said);
    expect(memory.recall).toHaveBeenCalledWith('u', [0.1, 0.2], 5);
    expect(memory.keep).toHaveBeenCalledWith('u', 'e agora?', [0.1, 0.2]);
    expect(memory.recall.mock.invocationCallOrder[0]).toBeLessThan(
      memory.keep.mock.invocationCallOrder[0]!,
    );
  });

  it('remember keeps without searching', async () => {
    await service.remember('u', 'gosto de desenhar');
    expect(memory.recall).not.toHaveBeenCalled();
    expect(memory.keep).toHaveBeenCalledOnce();
  });

  it('with memory off, nothing is embedded, kept or recalled', async () => {
    memory.enabled.mockResolvedValue(false);
    await expect(service.recall('u', 'oi')).resolves.toEqual([]);
    expect(ai.embed).not.toHaveBeenCalled();
    expect(memory.keep).not.toHaveBeenCalled();
  });

  it('a failed embedding never stops the conversation', async () => {
    ai.embed.mockRejectedValue(new Error('provider down'));
    await expect(service.recall('u', 'oi')).resolves.toEqual([]);
    expect(memory.keep).not.toHaveBeenCalled();
  });

  it('writes what was said with its day, and nothing without it', () => {
    expect(recalledText(said)).toContain(
      '- 2026-11-25: odeio decorar fórmulas',
    );
    expect(recalledText([])).toBe('');
  });
});
