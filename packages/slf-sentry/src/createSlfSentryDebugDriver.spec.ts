import type { Event } from 'slf';
import slfDebug from 'slf-debug';
import createSlfSentryDebugDriver from './createSlfSentryDebugDriver';
import createSlfSentryDriver from './createSlfSentryDriver';

vi.mock('slf-debug', () => ({ default: vi.fn() }));
vi.mock('./createSlfSentryDriver', () => ({ default: vi.fn() }));

describe('#createSlfSentryDebugDriver', () => {
  it('reuses the Sentry driver and forwards every event to both drivers', () => {
    const sentry = vi.fn();
    vi.mocked(createSlfSentryDriver).mockReturnValue(sentry);
    const log = createSlfSentryDebugDriver('test-dsn');
    const first: Event = { timeStamp: 1, name: 'test', level: 'error', params: ['first'] };
    const second: Event = { ...first, timeStamp: 2, params: ['second'] };

    log(first);
    log(second);

    expect(createSlfSentryDriver).toHaveBeenCalledTimes(1);
    expect(vi.mocked(slfDebug).mock.calls).toEqual([[first], [second]]);
    expect(sentry.mock.calls).toEqual([[first], [second]]);
  });
});
