"use server";

import { redirect } from "next/navigation";
import { requireEditor } from "@/lib/auth";
import { readMeetingForm, saveMeeting, setMeetingArchived, ValidationError } from "@/lib/data";
import type { FormState } from "@/components/form-state";

export async function saveMeetingAction(id: number | null, _prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireEditor();
  let meetingId: number;
  try {
    meetingId = await saveMeeting(id, readMeetingForm(form, user.id, id), user.id);
  } catch (e) {
    if (e instanceof ValidationError) return { error: "Please fix the highlighted fields.", fields: e.fields };
    throw e;
  }
  redirect(`/meetings/${meetingId}?saved=1`);
}

export async function archiveMeetingAction(id: number, archived: boolean) {
  const user = await requireEditor();
  await setMeetingArchived(id, archived, user.id);
  redirect(`/meetings/${id}`);
}
