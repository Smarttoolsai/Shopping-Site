/**
 * SERVER-SIDE ONLY: Structured JSON logger that automatically redacts
 * secrets, credentials, tokens, and customer personal data (PII).
 */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const REDACTED_KEYS_RE =
  /(password|passcode|secret|token|authorization|cookie|api[_-]?key|credential|private[_-]?key|email|mobile|phone|address|fulladdress|customername|recipientname)/i;

const LEVEL_RANK: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

export function redactSensitiveData(value: unknown, depth = 0): unknown {
  if (depth > 5) return '[MAX_DEPTH]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (value.length > 500) return `${value.slice(0, 500)}...[TRUNCATED]`;
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (value instanceof Error) {
    return { name: value.name, message: value.message.slice(0, 300) };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => redactSensitiveData(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEYS_RE.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSensitiveData(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export interface StructuredLogger {
  debug(event: string, meta?: Record<string, unknown>): void;
  info(event: string, meta?: Record<string, unknown>): void;
  warn(event: string, meta?: Record<string, unknown>): void;
  error(event: string, meta?: Record<string, unknown>): void;
}

export function createStructuredLogger(
  minLevel: LogLevel = 'info',
  sink: (line: string) => void = (line) => console.log(line)
): StructuredLogger {
  const emit = (level: LogLevel, event: string, meta?: Record<string, unknown>) => {
    if (LEVEL_RANK[level] < LEVEL_RANK[minLevel]) return;
    const entry = {
      ts: new Date().toISOString(),
      level,
      service: 'bazarmart-backend',
      event,
      ...(meta ? { meta: redactSensitiveData(meta) } : {}),
    };
    sink(JSON.stringify(entry));
  };

  return {
    debug: (event, meta) => emit('debug', event, meta),
    info: (event, meta) => emit('info', event, meta),
    warn: (event, meta) => emit('warn', event, meta),
    error: (event, meta) => emit('error', event, meta),
  };
}
