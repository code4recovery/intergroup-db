"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { searchAreaGroups, type AreaSuggestion } from "@/lib/area";
import { requireUser } from "@/lib/auth";
import { deleteContact, saveContact, saveGroup, ValidationError } from "@/lib/data";
import type { FormState } from "@/components/form-state";

export async function saveGroupAction(id: number | null, _prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  let groupId: number;
  try {
    groupId = await saveGroup(id, form, user.id);
  } catch (e) {
    if (e instanceof ValidationError) return { error: "Please fix the highlighted fields.", fields: e.fields };
    throw e;
  }
  redirect(`/groups/${groupId}?saved=1`);
}

export async function saveContactAction(groupId: number, contactId: number | null, form: FormData) {
  const user = await requireUser();
  saveContact(contactId, groupId, form, user.id);
  // A redirect that only adds #contacts is handled as a scroll on the same page, without new data; refresh() re-renders it.
  refresh();
  redirect(`/groups/${groupId}#contacts`);
}

export async function deleteContactAction(groupId: number, contactId: number) {
  const user = await requireUser();
  deleteContact(contactId, user.id);
  // A redirect that only adds #contacts is handled as a scroll on the same page, without new data; refresh() re-renders it.
  refresh();
  redirect(`/groups/${groupId}#contacts`);
}

/** Suggestions for the service number field: Area groups matching a name, city or number. */
export async function searchAreaGroupsAction(query: string): Promise<AreaSuggestion[]> {
  await requireUser();
  return searchAreaGroups(query.slice(0, 100));
}
