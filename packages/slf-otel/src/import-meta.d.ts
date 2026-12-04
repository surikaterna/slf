export {};

declare global {
  interface ImportMeta {
    readonly env?: {
      readonly VITE_OTEL_EXPORTER_OTLP_LOGS_ENDPOINT?: string;
      readonly OTEL_EXPORTER_OTLP_LOGS_ENDPOINT?: string;
    };
  }
}
