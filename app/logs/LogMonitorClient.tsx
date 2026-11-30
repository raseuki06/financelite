"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { LogEntry, LogLevel } from "@/lib/logger";

interface LogMonitorClientProps {
  initialLogs: LogEntry[];
  maxLogs: number;
}

type LevelFilter = "ALL" | LogLevel;

const LEVEL_BADGE_STYLES: Record<LogLevel, string> = {
  INFO: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  WARN: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  ERROR: "bg-rose-500/15 text-rose-400 border-rose-500/30",
};

const LEVEL_CARD_STYLES: Record<LogLevel, string> = {
  INFO: "border-emerald-500/30 bg-emerald-950/20 text-emerald-400",
  WARN: "border-amber-500/30 bg-amber-950/20 text-amber-400",
  ERROR: "border-rose-500/30 bg-rose-950/20 text-rose-400",
};

function formatTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function LogMonitorClient({
  initialLogs,
  maxLogs,
}: LogMonitorClientProps) {
  const [logs, setLogs] = useState<LogEntry[]>(initialLogs);
  const [levelFilter, setLevelFilter] = useState<LevelFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const fetchLogs = useCallback(async () => {
    setIsRefreshing(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/logs", {
        method: "GET",
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = (await response.json()) as { logs?: LogEntry[] };
      setLogs(Array.isArray(data.logs) ? data.logs : []);
      setLastUpdated(new Date().toISOString());
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? `Gagal memuat log: ${error.message}`
          : "Gagal memuat log dari server."
      );
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  const handleClearLogs = async () => {
    setIsClearing(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/logs", {
        method: "DELETE",
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      setLogs([]);
      setLastUpdated(new Date().toISOString());
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? `Gagal membersihkan log: ${error.message}`
          : "Gagal membersihkan log."
      );
    } finally {
      setIsClearing(false);
    }
  };

  useEffect(() => {
    if (!autoRefresh) {
      return;
    }

    const timer = setInterval(() => {
      void fetchLogs();
    }, 5000);

    return () => clearInterval(timer);
  }, [autoRefresh, fetchLogs]);

  const counts = useMemo(() => {
    const summary: Record<LogLevel, number> = {
      INFO: 0,
      WARN: 0,
      ERROR: 0,
    };

    for (const entry of logs) {
      summary[entry.level] += 1;
    }
    return summary;
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    return logs.filter((entry) => {
      if (levelFilter !== "ALL" && entry.level !== levelFilter) {
        return false;
      }

      if (!normalizedQuery) {
        return true;
      }

      const metaText = JSON.stringify(entry.meta).toLowerCase();
      return (
        entry.context.toLowerCase().includes(normalizedQuery) ||
        entry.message.toLowerCase().includes(normalizedQuery) ||
        metaText.includes(normalizedQuery)
      );
    });
  }, [logs, levelFilter, searchQuery]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans">
      <nav className="sticky top-0 z-40 border-b border-slate-800 bg-slate-950/90 backdrop-blur-md px-6 py-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="text-xs font-semibold px-3 py-1.5 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300 transition"
            >
              ← Beranda
            </Link>
            <div>
              <h1 className="text-lg font-black tracking-tight">
                Finance<span className="text-indigo-500">Lite</span> Server Logs
              </h1>
              <p className="text-xs text-slate-400">
                Monitoring log terstruktur &amp; debugging runtime server
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoRefresh((prev) => !prev)}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold transition ${
                autoRefresh
                  ? "bg-indigo-600/20 border-indigo-500/40 text-indigo-300"
                  : "bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800"
              }`}
            >
              {autoRefresh ? "Auto-Refresh: ON (5s)" : "Auto-Refresh: OFF"}
            </button>

            <button
              type="button"
              onClick={() => void fetchLogs()}
              disabled={isRefreshing}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold transition"
            >
              {isRefreshing ? "Memuat..." : "Refresh"}
            </button>

            <button
              type="button"
              onClick={() => void handleClearLogs()}
              disabled={isClearing || logs.length === 0}
              className="px-4 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500 hover:text-white disabled:opacity-40 disabled:hover:bg-rose-500/10 disabled:hover:text-rose-400 text-rose-400 text-xs font-bold transition"
            >
              {isClearing ? "Membersihkan..." : "Bersihkan Log"}
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-6">
        <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl border border-indigo-500/30 bg-indigo-950/20">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
              Total Tersimpan
            </p>
            <p className="text-2xl font-black mt-1">
              {logs.length}{" "}
              <span className="text-sm font-medium text-slate-400">
                / {maxLogs}
              </span>
            </p>
          </div>

          {(["INFO", "WARN", "ERROR"] as const).map((level) => (
            <div
              key={level}
              className={`p-4 rounded-2xl border ${LEVEL_CARD_STYLES[level]}`}
            >
              <p className="text-xs font-semibold uppercase tracking-wider">
                {level}
              </p>
              <p className="text-2xl font-black mt-1 text-slate-100">
                {counts[level]}
              </p>
            </div>
          ))}
        </section>

        <section className="p-4 rounded-2xl border border-slate-800 bg-slate-900/70 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {(["ALL", "INFO", "WARN", "ERROR"] as const).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setLevelFilter(level)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                  levelFilter === level
                    ? "bg-indigo-600 border-indigo-500 text-white"
                    : "bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200"
                }`}
              >
                {level}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari context, message, atau meta..."
              className="w-full md:w-72 px-3.5 py-2 rounded-xl border border-slate-800 bg-slate-950 text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {lastUpdated && (
              <span className="hidden lg:inline text-[11px] text-slate-400 whitespace-nowrap">
                Diperbarui: {formatTimestamp(lastUpdated)}
              </span>
            )}
          </div>
        </section>

        {errorMessage && (
          <div className="p-4 rounded-2xl border border-rose-500/40 bg-rose-950/30 text-rose-300 text-sm">
            {errorMessage}
          </div>
        )}

        <section className="space-y-3">
          {filteredLogs.length === 0 ? (
            <div className="p-10 rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-300">
                {logs.length === 0
                  ? "Belum ada log tersimpan di memori server."
                  : "Tidak ada log yang cocok dengan filter saat ini."}
              </p>
              <p className="text-xs text-slate-500">
                Gunakan{" "}
                <code className="px-1.5 py-0.5 rounded bg-slate-800 text-indigo-300 font-mono">
                  logger.info(context, message, meta)
                </code>
                ,{" "}
                <code className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 font-mono">
                  logger.warn(...)
                </code>
                , atau{" "}
                <code className="px-1.5 py-0.5 rounded bg-slate-800 text-rose-300 font-mono">
                  logger.error(...)
                </code>{" "}
                di kode server untuk mencatat log.
              </p>
            </div>
          ) : (
            filteredLogs.map((entry) => {
              const hasMeta = Object.keys(entry.meta).length > 0;
              return (
                <article
                  key={entry.id}
                  className="p-4 rounded-2xl border border-slate-800 bg-slate-900/60 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-bold tracking-wide ${LEVEL_BADGE_STYLES[entry.level]}`}
                      >
                        {entry.level}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-lg bg-slate-800 text-indigo-300 text-xs font-mono">
                        {entry.context}
                      </span>
                    </div>
                    <time
                      dateTime={entry.timestamp}
                      title={entry.timestamp}
                      className="text-xs font-mono text-slate-400"
                    >
                      {formatTimestamp(entry.timestamp)}
                    </time>
                  </div>

                  <p className="text-sm text-slate-100 leading-relaxed break-words">
                    {entry.message}
                  </p>

                  {hasMeta && (
                    <pre className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 text-xs font-mono text-slate-300 overflow-x-auto">
                      {JSON.stringify(entry.meta, null, 2)}
                    </pre>
                  )}
                </article>
              );
            })
          )}
        </section>
      </main>
    </div>
  );
}

