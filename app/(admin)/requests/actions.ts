"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { eq } from "drizzle-orm";
import { requireEditor } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { readMeetingForm, saveMeeting, ValidationError } from "@/lib/data";
import { approveRequest, declineRequest, markApprovedAfterEdit } from "@/lib/requests";
import { clean } from "@/lib/normalize";
import type { FormState } from "@/components/form-state";

/** Back to the list. refresh() re-renders the shared layout too, so the nav's pending count updates. */
function done(id: number): never {
  refresh();
  redirect(`/requests?done=${id}`);
}

function pending(id: number) {
  const request = db.select().from(schema.requests).where(eq(schema.requests.id, id)).get();
  if (!request || request.status !== "pending") redirect(`/requests/${id}`);
  return request;
}

export async function approveAction(id: number) {
  const user = await requireEditor();
  try {
    await approveRequest(pending(id), user.id);
  } catch (e) {
    // The meeting has no group, or the request needs a new location and something it needs is missing:
    // fix it with Edit, then approve.
    if (e instanceof ValidationError) redirect(`/requests/${id}?missing=${Object.keys(e.fields).join(",")}`);
    throw e;
  }
  done(id);
}

export async function declineAction(id: number, form: FormData) {
  const user = await requireEditor();
  declineRequest(pending(id), user.id, clean(form.get("note")));
  done(id);
}

export async function approveWithEditsAction(id: number, _prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireEditor();
  const request = pending(id);
  try {
    const meetingId = await saveMeeting(request.meetingId, readMeetingForm(form, user.id, request.meetingId, { requireGroup: true }), user.id, id);
    markApprovedAfterEdit(request, meetingId, user.id);
  } catch (e) {
    if (e instanceof ValidationError) return { error: "Please fix the highlighted fields.", fields: e.fields };
    throw e;
  }
  done(id);
}
