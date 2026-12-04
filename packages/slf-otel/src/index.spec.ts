import { logs, SeverityNumber } from '@opentelemetry/api-logs';
import type { Event } from 'slf';
import debug from 'slf-debug';
import { afterEach, expect, it, vi } from 'vitest';
import createSlfDriver from './index';

vi.mock('slf-debug', () => ({ default: vi.fn() }));
const event = (level: Event['level'], ...params: unknown[]): Event => ({ level, params, name: 'worker', timeStamp: 1700000000000 });
const emit = vi.fn();
function spyOnProvider() {
  return vi.spyOn(logs, 'getLogger').mockReturnValue({ emit, enabled: () => true });
}
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

it.each([
  [undefined, ' ', '', false],
  [undefined, '', 'http://collector', false],
  [undefined, 'http://collector/v1/logs', '', true],
  [false, 'http://collector/v1/logs', '', false],
  [true, '', '', true]
] as const)('gates provider access and flushing: %s, %s, %s', async (enabled, logsEndpoint, baseEndpoint, expected) => {
  vi.stubEnv('OTEL_EXPORTER_OTLP_LOGS_ENDPOINT', logsEndpoint);
  vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', baseEndpoint);
  vi.stubEnv('VITE_OTEL_EXPORTER_OTLP_ENDPOINT', baseEndpoint);
  vi.stubEnv('VITE_OTEL_EXPORTER_OTLP_LOGS_ENDPOINT', '');
  const getLogger = spyOnProvider();
  const forceFlush = vi.fn(async () => {});
  const driver = createSlfDriver({ enabled, forceFlush });
  driver(event('error'));
  await driver.shutdown();
  expect(debug).toHaveBeenCalledOnce();
  expect(getLogger).toHaveBeenCalledTimes(Number(expected));
  expect(forceFlush).toHaveBeenCalledTimes(Number(expected));
});

it('keeps shutdown pending until forceFlush resolves', async () => {
  const flush = Promise.withResolvers<void>();
  const driver = createSlfDriver({ enabled: true, forceFlush: () => flush.promise });
  const onShutdown = vi.fn();
  const shutdown = driver.shutdown().then(onShutdown);

  await Promise.resolve();
  expect(onShutdown).not.toHaveBeenCalled();

  flush.resolve();
  await shutdown;
  expect(onShutdown).toHaveBeenCalledOnce();
});

it('keeps local output for the whole batch and exports error and critical by default', () => {
  const getLogger = spyOnProvider();
  const error = new TypeError('bad input');
  createSlfDriver({ enabled: true })(event('warn'), event('error', 'job %s failed: %s', 42, error.message), event('critical', error), event('critital' as Event['level']));
  expect(debug).toHaveBeenCalledTimes(4);
  expect(getLogger).toHaveBeenCalledWith('worker');
  expect(emit.mock.calls.map(([record]) => record.severityNumber)).toEqual([SeverityNumber.ERROR, SeverityNumber.FATAL, SeverityNumber.FATAL]);
  expect(emit.mock.calls[0][0]).toMatchObject({ timestamp: new Date(1700000000000), severityText: 'ERROR', body: 'job 42 failed: bad input' });
  expect(emit.mock.calls[1][0].attributes).toEqual({ 'exception.type': 'TypeError', 'exception.message': 'bad input', 'exception.stacktrace': error.stack });
});

it('defaults to local output without endpoint variables and supports explicit export', () => {
  spyOnProvider();
  // Vitest resolves import.meta.env via process.env.
  vi.stubGlobal('process', { env: {} });
  try {
    const message = event('error', 'job %s: %j', 'sync', { retries: 2 });
    createSlfDriver()(message);
    createSlfDriver({ enabled: true })(message);
    expect(debug).toHaveBeenCalledTimes(2);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith(expect.objectContaining({ body: 'job sync: {"retries":2}' }));
  } finally {
    vi.unstubAllGlobals();
  }
});

it('uses the Vite logs endpoint unless explicitly disabled', () => {
  vi.stubEnv('OTEL_EXPORTER_OTLP_LOGS_ENDPOINT', '');
  vi.stubEnv('VITE_OTEL_EXPORTER_OTLP_LOGS_ENDPOINT', 'https://collector.example/v1/logs');
  spyOnProvider();
  createSlfDriver()(event('error'));
  createSlfDriver({ enabled: false })(event('error'));
  expect(emit).toHaveBeenCalledTimes(1);
});

it('honors a lower export minimum and continues after an emit failure', () => {
  spyOnProvider();
  emit.mockImplementationOnce(() => {
    throw new Error('unavailable');
  });
  createSlfDriver({ enabled: true, level: 'warn' })(event('info'), event('warn'), event('error'));
  expect(emit).toHaveBeenCalledTimes(2);
  expect(debug).toHaveBeenCalledTimes(3);
});

it('applies shouldIgnore only to export-eligible events and still exports if the filter throws', () => {
  const getLogger = spyOnProvider();
  const ignored = event('error', 'ignore');
  const kept = event('error', 'keep');
  const shouldIgnore = vi
    .fn<(event: Event) => boolean>()
    .mockReturnValueOnce(true)
    .mockImplementationOnce(() => {
      throw new Error('filter failed');
    });
  createSlfDriver({ enabled: false, shouldIgnore })(ignored);
  createSlfDriver({ enabled: true, shouldIgnore })(event('warn'), ignored, kept);
  expect(shouldIgnore.mock.calls).toEqual([[ignored], [kept]]);
  expect(debug).toHaveBeenCalledTimes(4);
  expect(getLogger).toHaveBeenCalledOnce();
  expect(emit).toHaveBeenCalledWith(expect.objectContaining({ body: 'keep' }));
});
