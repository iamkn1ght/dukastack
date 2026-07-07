/**
 * Structured logging port. The domain depends on this interface, not on any
 * concrete logger, so packages stay dependency-light and the API can bind a
 * Pino instance while tests bind a silent or in-memory logger.
 */
export type LogFields = Readonly<Record<string, unknown>>;

export interface Logger {
  debug(msg: string, fields?: LogFields): void;
  info(msg: string, fields?: LogFields): void;
  warn(msg: string, fields?: LogFields): void;
  error(msg: string, fields?: LogFields): void;
  /** Return a child logger with `bindings` merged into every line (e.g. request id). */
  child(bindings: LogFields): Logger;
}

export const noopLogger: Logger = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
  child: () => noopLogger,
};

/** In-memory logger for assertions in tests. */
export class MemoryLogger implements Logger {
  readonly entries: Array<{ level: string; msg: string; fields: LogFields }> = [];

  private constructor(private readonly bindings: LogFields) {}

  static create(bindings: LogFields = {}): MemoryLogger {
    return new MemoryLogger(bindings);
  }

  private write(level: string, msg: string, fields?: LogFields): void {
    this.entries.push({ level, msg, fields: { ...this.bindings, ...fields } });
  }

  debug(msg: string, fields?: LogFields): void {
    this.write("debug", msg, fields);
  }
  info(msg: string, fields?: LogFields): void {
    this.write("info", msg, fields);
  }
  warn(msg: string, fields?: LogFields): void {
    this.write("warn", msg, fields);
  }
  error(msg: string, fields?: LogFields): void {
    this.write("error", msg, fields);
  }
  child(bindings: LogFields): Logger {
    const merged = { ...this.bindings, ...bindings };
    const c = new MemoryLogger(merged);
    // Share the sink so parent assertions see child lines.
    (c as { entries: MemoryLogger["entries"] }).entries = this.entries;
    return c;
  }
}
