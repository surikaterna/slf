import { format } from 'node:util';
import { logs, SeverityNumber } from '@opentelemetry/api-logs';
import type { Event } from 'slf';
import slfDebugDriver from 'slf-debug';

export interface SlfOtelOptions {
  /** Enables or disables OpenTelemetry export. Defaults to enabled when a nonblank logs-specific endpoint is configured. */
  enabled?: boolean;
  /** Lowest SLF severity to export. Defaults to `'error'`, which includes `critical`. */
  level?: Event['level'];
  /** Return `true` to skip export for an eligible event. Local output is unaffected. If the callback throws, export proceeds. */
  shouldIgnore?: (event: Event) => boolean;
  /** Flushes pending records from the application's provider. `driver.shutdown()` awaits this callback only when export is enabled. */
  forceFlush?: () => Promise<void>;
}

const severity = {
  debug: SeverityNumber.DEBUG,
  info: SeverityNumber.INFO,
  warn: SeverityNumber.WARN,
  error: SeverityNumber.ERROR,
  critical: SeverityNumber.FATAL,
  // SLF 2.x emits this spelling from log.critical().
  critital: SeverityNumber.FATAL
};

function emit(event: Event, minimum: SeverityNumber, shouldIgnore: SlfOtelOptions['shouldIgnore']) {
  const severityNumber = severity[event.level];
  if (!(severityNumber >= minimum)) return;
  try {
    if (shouldIgnore?.(event)) return;
  } catch {
    // If the filter throws, continue exporting the event.
  }

  const error = event.params.find((param): param is Error => param instanceof Error);
  logs.getLogger(event.name).emit({
    timestamp: new Date(event.timeStamp),
    severityNumber,
    severityText: SeverityNumber[severityNumber],
    body: format(...event.params),
    attributes: error && {
      'exception.type': error.name,
      'exception.message': error.message,
      ...(error.stack && { 'exception.stacktrace': error.stack })
    }
  });
}

export interface SlfOtelDriver {
  (...events: Event[]): void;
  shutdown(): Promise<void>;
}

function hasConfiguredEndpoint(): boolean {
  return Boolean(globalThis.process?.env?.OTEL_EXPORTER_OTLP_LOGS_ENDPOINT?.trim() || import.meta.env?.VITE_OTEL_EXPORTER_OTLP_LOGS_ENDPOINT?.trim() || import.meta.env?.OTEL_EXPORTER_OTLP_LOGS_ENDPOINT?.trim());
}

export default function createSlfDriver(options: SlfOtelOptions = {}): SlfOtelDriver {
  const enabled = options.enabled ?? hasConfiguredEndpoint();
  const minimum = severity[options.level ?? 'error'];

  const driver = (...events: Event[]) => {
    for (const event of events) {
      slfDebugDriver(event);
      if (enabled) {
        try {
          emit(event, minimum, options.shouldIgnore);
        } catch {
          // A failing telemetry provider must not interrupt application logging.
        }
      }
    }
  };
  driver.shutdown = async () => {
    if (enabled) await options.forceFlush?.();
  };
  return driver;
}
