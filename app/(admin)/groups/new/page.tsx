import type { Metadata } from "next";
import { requireEditor } from "@/lib/auth";
import { GroupForm } from "@/components/group-form";
import { saveGroupAction } from "../actions";

// Admin pages read the session and live data on every request.
export const instant = false;

export const metadata: Metadata = { title: "Add group" };

export default async function NewGroupPage() {
  await requireEditor();
  return (
    <div className="max-w-2xl space-y-4">
      <h1>Add group</h1>
      <GroupForm action={saveGroupAction.bind(null, null)} />
    </div>
  );
}
