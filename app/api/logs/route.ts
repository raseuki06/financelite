import { NextRequest, NextResponse } from "next/server";
import { clearLogs, getLogs, MAX_LOG_ENTRIES, type LogLevel } from "@/lib/logger";

export const dynamic = "force-dynamic";

const VALID_LEVELS: ReadonlySet<LogLevel> = new Set(["INFO", "WARN", "ERROR"]);

export async function GET(request: NextRequest) {
  try {
    const levelParam = request.nextUrl.searchParams.get("level")?.toUpperCase();
    const limitParam = request.nextUrl.searchParams.get("limit");

    let level: LogLevel | undefined;
    if (levelParam && levelParam !== "ALL") {
      if (!VALID_LEVELS.has(levelParam as LogLevel)) {
        return NextResponse.json(
          { error: "Invalid level parameter. Expected INFO, WARN, or ERROR." },
          { status: 400 }
        );
      }
      level = levelParam as LogLevel;
    }

    let limit: number | undefined;
    if (limitParam !== null) {
      const parsed = Number.parseInt(limitParam, 10);
      if (Number.isNaN(parsed) || parsed <= 0) {
        return NextResponse.json(
          { error: "Invalid limit parameter. Expected a positive integer." },
          { status: 400 }
        );
      }
      limit = parsed;
    }

    const logs = getLogs({ level, limit });

    return NextResponse.json(
      {
        logs,
        count: logs.length,
        maxLogs: MAX_LOG_ENTRIES,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: "Failed to retrieve logs.",
        detail: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  try {
    const cleared = clearLogs();

    return NextResponse.json(
      {
        message: "All in-memory logs cleared.",
        cleared,
        logs: [],
        count: 0,
        maxLogs: MAX_LOG_ENTRIES,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: "Failed to clear logs.",
        detail: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}

