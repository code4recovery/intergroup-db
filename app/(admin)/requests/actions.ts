"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { readMeetingForm, saveMeeting, ValidationError } from "@/lib/data";
import { approveRequest, declineRequest, markApprovedAfterEdit } from "@/lib/requests";
import { clean } from "@/lib/normalize";
import type { FormState } from "@/components/form-state";

function pending(id: number) {
  const request = db.select().from(schema.requests).where(eq(schema.requests.id, id)).get();
  if (!request || request.status !== "pending") redirect(`/requests/${id}`);
  return request;
}

export async function approveAction(id: number) {
  const user = await requireUser();
  await approveRequest(pending(id), user.id);
  redirect(`/requests?done=${id}`);
}

export async function declineAction(id: number, form: FormData) {
  const user = await requireUser();
  declineRequest(pending(id), user.id, clean(form.get("note")));
  redirect(`/requests?done=${id}`);
}

export async function approveWithEditsAction(id: number, _prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const request = pending(id);
  try {
    const meetingId = await saveMeeting(request.meetingId, readMeetingForm(form, user.id, request.meetingId), user.id, id);
    markApprovedAfterEdit(request, meetingId, user.id);
  } catch (e) {
    if (e instanceof ValidationError) return { error: "Please fix the highlighted fields.", fields: e.fields };
    throw e;
  }
  redirect(`/requests?done=${id}`);
}
