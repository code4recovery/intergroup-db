"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { searchAreaGroups, type AreaSuggestion } from "@/lib/area";
import { requireEditor, requireUser } from "@/lib/auth";
import { deleteContact, deleteVisit, getVisit, saveContact, saveGroup, saveVisit, ValidationError } from "@/lib/data";
import { canChangeVisit } from "@/lib/roles";
import type { FormState } from "@/components/form-state";

export async function saveGroupAction(id: number | null, _prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireEditor();
  let groupId: number;
  try {
    groupId = await saveGroup(id, form, user.id);
  } catch (e) {
    if (e instanceof ValidationError) return { error: "Please fix the highlighted fields.", fields: e.fields };
    throw e;
  }
  redirect(`/groups/${groupId}?saved=1`);
}

/** Anyone signed in can add a contact; changing one takes an editor. */
export async function saveContactAction(groupId: number, contactId: number | null, form: FormData) {
  const user = contactId === null ? await requireUser() : await requireEditor();
  saveContact(contactId, groupId, form, user.id);
  // A redirect that only adds #contacts is handled as a scroll on the same page, without new data; refresh() re-renders it.
  refresh();
  redirect(`/groups/${groupId}#contacts`);
}

export async function deleteContactAction(groupId: number, contactId: number) {
  const user = await requireEditor();
  deleteContact(contactId, user.id);
  // A redirect that only adds #contacts is handled as a scroll on the same page, without new data; refresh() re-renders it.
  refresh();
  redirect(`/groups/${groupId}#contacts`);
}

/** The signed-in user, if they can change this visit (or are logging a new one); otherwise back to the group. */
async function requireVisitAccess(groupId: number, visitId: number | null) {
  const user = await requireUser();
  if (visitId !== null) {
    const visit = getVisit(visitId);
    if (!visit || !canChangeVisit(user, visit)) redirect(`/groups/${groupId}`);
  }
  return user;
}

export async function saveVisitAction(groupId: number, visitId: number | null, form: FormData) {
  const user = await requireVisitAccess(groupId, visitId);
  saveVisit(visitId, groupId, form, user.id);
  refresh();
  redirect(`/groups/${groupId}#visits`);
}

export async function deleteVisitAction(groupId: number, visitId: number) {
  const user = await requireVisitAccess(groupId, visitId);
  deleteVisit(visitId, user.id);
  refresh();
  redirect(`/groups/${groupId}#visits`);
}

/** Suggestions for the service number field: Area groups matching a name, city or number. */
export async function searchAreaGroupsAction(query: string): Promise<AreaSuggestion[]> {
  await requireEditor();
  return searchAreaGroups(query.slice(0, 100));
}
