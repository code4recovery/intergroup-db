import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { formOptions } from "@/lib/options";
import { MeetingForm } from "@/components/meeting-form";
import { DEFAULT_LANGUAGE } from "@/lib/meeting-types";
import { saveMeetingAction } from "../actions";

// Admin pages read the session and live data on every request.
export const instant = false;

export const metadata: Metadata = { title: "Add meeting" };

export default async function NewMeetingPage() {
  await requireUser();
  return (
    <div className="space-y-4">
      <h1>Add meeting</h1>
      <MeetingForm action={saveMeetingAction.bind(null, null)} {...formOptions()} defaults={{ day: 1, types: [DEFAULT_LANGUAGE] }} isNew submitLabel="Add meeting" />
    </div>
  );
}
