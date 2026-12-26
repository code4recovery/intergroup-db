import type { Metadata } from "next";
import { requireEditor } from "@/lib/auth";
import { HistoryList } from "@/components/history-list";

// Admin pages read the session and live data on every request.
export const instant = false;

export const metadata: Metadata = { title: "History" };

export default async function HistoryPage() {
  await requireEditor();
  return (
    <div className="space-y-4">
      <h1>Change history</h1>
      <div className="card">
        <HistoryList limit={300} showEntity hideBulkChanges />
      </div>
    </div>
  );
}
