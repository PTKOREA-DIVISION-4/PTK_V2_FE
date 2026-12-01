import type { Metadata } from "next";
import { MonitorView } from "@/features/admin-monitor/MonitorView";

export const metadata: Metadata = {
  title: "운영 모니터링 · Division 4",
  robots: { index: false, follow: false },
};

export default function AdminMonitorPage() {
  return <MonitorView />;
}
