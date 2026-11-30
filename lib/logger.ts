export type LogLevel = "INFO" | "WARN" | "ERROR";

export type LogMeta = Record<string, unknown>;

export interface LogEntry {
  id: string;
  timestamp: string;
  level: LogLevel;
  context: string;
  message: string;
  meta: LogMeta;
}

export interface GetLogsOptions {
  level?: LogLevel;
  limit?: number;
}

export const MAX_LOG_ENTRIES = 100;

const globalForLogger = globalThis as typeof globalThis & {
  __financeliteLogStore?: LogEntry[];
};

function getLogStore(): LogEntry[] {
  if (!globalForLogger.__financeliteLogStore) {
    globalForLogger.__financeliteLogStore = [];
  }
  return globalForLogger.__financeliteLogStore;
}

function generateLogId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function sanitizeValue(value: unknown, seen = new WeakSet<object>()): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === "bigint") {
    return value.toString();
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      stack: value.stack,
    };
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "object") {
    if (seen.has(value)) {
      return "[Circular]";
    }
    seen.add(value);

    if (Array.isArray(value)) {
      return value.map((item) => sanitizeValue(item, seen));
    }

    const sanitizedObj: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      if (typeof val !== "function" && typeof val !== "symbol") {
        sanitizedObj[key] = sanitizeValue(val, seen);
      }
    }
    return sanitizedObj;
  }

  if (typeof value === "function" || typeof value === "symbol") {
    return String(value);
  }

  return value;
}

function normalizeMeta(meta?: LogMeta): LogMeta {
  if (!meta) {
    return {};
  }
  const sanitized = sanitizeValue(meta);
  if (sanitized && typeof sanitized === "object" && !Array.isArray(sanitized)) {
    return sanitized as LogMeta;
  }
  return {};
}

function writeToConsole(entry: LogEntry): void {
  const structuredPayload = {
    timestamp: entry.timestamp,
    level: entry.level,
    context: entry.context,
    message: entry.message,
    meta: entry.meta,
  };

  const serialized = JSON.stringify(structuredPayload);

  switch (entry.level) {
    case "ERROR":
      console.error(serialized);
      break;
    case "WARN":
      console.warn(serialized);
      break;
    case "INFO":
    default:
      console.info(serialized);
      break;
  }
}

function recordLog(
  level: LogLevel,
  context: string,
  message: string,
  meta?: LogMeta
): LogEntry {
  const entry: LogEntry = {
    id: generateLogId(),
    timestamp: new Date().toISOString(),
    level,
    context: context.trim() || "app",
    message,
    meta: normalizeMeta(meta),
  };

  const store = getLogStore();
  store.unshift(entry);
  if (store.length > MAX_LOG_ENTRIES) {
    store.length = MAX_LOG_ENTRIES;
  }

  writeToConsole(entry);
  return entry;
}

/**
 * Structured server logger that outputs JSON logs to the server console
 * and retains the latest 100 entries in server memory.
 */
export const logger = {
  info(context: string, message: string, meta?: LogMeta): LogEntry {
    return recordLog("INFO", context, message, meta);
  },
  warn(context: string, message: string, meta?: LogMeta): LogEntry {
    return recordLog("WARN", context, message, meta);
  },
  error(context: string, message: string, meta?: LogMeta): LogEntry {
    return recordLog("ERROR", context, message, meta);
  },
  log(level: LogLevel, context: string, message: string, meta?: LogMeta): LogEntry {
    return recordLog(level, context, message, meta);
  },
};

/**
 * Returns the latest in-memory log entries (newest first).
 */
export function getLogs(options: GetLogsOptions = {}): LogEntry[] {
  const store = getLogStore();
  const filtered = options.level
    ? store.filter((entry) => entry.level === options.level)
    : store;

  if (typeof options.limit === "number" && options.limit > 0) {
    return filtered.slice(0, Math.min(options.limit, MAX_LOG_ENTRIES));
  }

  return filtered.slice();
}

/**
 * Clears all in-memory log entries and returns the number of removed entries.
 */
export function clearLogs(): number {
  const store = getLogStore();
  const clearedCount = store.length;
  store.length = 0;
  return clearedCount;
}

