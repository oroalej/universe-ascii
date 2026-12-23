import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onDemand } from '@/app/data.ts';

describe('what is loaded on demand', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('is asked for once', async () => {
    const load = vi.fn(async () => 'here');
    const ask = onDemand('it', load);
    expect(load).not.toHaveBeenCalled();
    expect(ask()).toBeNull();
    expect(ask()).toBeNull();
    await vi.advanceTimersByTimeAsync(0);
    expect(ask()).toBe('here');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('is asked for again some time after a failure', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const load = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue('here');
    const ask = onDemand('it', load);
    ask();
    await vi.advanceTimersByTimeAsync(5000);
    expect(ask()).toBeNull();
    expect(load).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(6000);
    ask();
    await vi.advanceTimersByTimeAsync(0);
    expect(ask()).toBe('here');
    expect(load).toHaveBeenCalledTimes(2);
  });
});
