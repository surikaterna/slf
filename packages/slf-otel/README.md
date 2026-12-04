# slf-otel

SLF driver for `slf-debug` output and optional OpenTelemetry log export.

## Install

```bash
npm install slf slf-debug slf-otel debug @opentelemetry/api-logs
```

Browser builds must provide a polyfill for the `format` export from `node:util`.

## Quick start

For remote delivery, configure the exporter and register a logger provider in your application's OpenTelemetry SDK setup.

```ts
import debug from 'debug';
import { LoggerFactory } from 'slf';
import createSlfDriver from 'slf-otel';

debug.enable('api:*');
LoggerFactory.setFactory(createSlfDriver());

const log = LoggerFactory.getLogger('api:orders');
log.error('Order sync failed: %s', 'o-123');
```

## Exports

- Default export: `createSlfDriver(options?)` returns a callable driver with an async `shutdown()` method.
- Named type exports: `SlfOtelOptions`, `SlfOtelDriver`.

## Options

`createSlfDriver()` enables OTEL logging when `OTEL_EXPORTER_OTLP_LOGS_ENDPOINT` is nonblank in `process.env` or exposed in `import.meta.env`. Vite apps can use `import.meta.env.VITE_OTEL_EXPORTER_OTLP_LOGS_ENDPOINT`. A general OTLP endpoint alone leaves the driver in local-only mode; pass `enabled: true` if the application uses that endpoint for logs.

`SlfOtelOptions`:

| Option | Default | Behavior |
| --- | --- | --- |
| `enabled` | Logs endpoint detection | Overrides endpoint detection. Set `false` for local output only. |
| `level` | `'error'` | Lowest severity to export, inclusive. The default includes `critical`. SLF's own minimum applies first. |
| `shouldIgnore` | None | Return `true` to skip export for an eligible event. If the callback throws, export proceeds. |
| `forceFlush` | None | `driver.shutdown()` awaits this callback when export is enabled. |

## Flushing before exit

To drain pending records, pass the application provider's `forceFlush` method through a callback:

```ts
const driver = createSlfDriver({ forceFlush: () => loggerProvider.forceFlush() });
LoggerFactory.setFactory(driver);

// After the last log call, before shutting down the application's provider:
await driver.shutdown();
```

`shutdown()` awaits the callback only when OTEL logging is enabled. The application remains responsible for shutting down its provider.

## What gets sent to OpenTelemetry

- **Scope and time:** The SLF logger name becomes the instrumentation scope. The timestamp is the original SLF event time.
- **Message and errors:** The body uses `util.format`-style formatting in both Node and browsers. The first `Error` argument supplies the exception type, message, and stack when available.
- **Severity and tracing:** `critical` maps to `FATAL`. The SDK uses the active context at emission for trace correlation.
- Every event received by the driver also goes to `slf-debug`. `DEBUG` filters local output independently of remote export.
