import type { Metadata } from "next";
import { getLogs, MAX_LOG_ENTRIES } from "@/lib/logger";
import LogMonitorClient from "./LogMonitorClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Server Log Monitoring | FinanceLite",
  description: "Pantau log terstruktur dan error debugging aplikasi secara langsung.",
};

export default function LogsPage() {
  const initialLogs = getLogs();

  return <LogMonitorClient initialLogs={initialLogs} maxLogs={MAX_LOG_ENTRIES} />;
}

