import type { Metadata } from "next";
import { Suspense } from "react";
import { isNull } from "drizzle-orm";
import { connection } from "next/server";
import { db, schema } from "@/lib/db";
import { dayName, formatTime } from "@/lib/format";
import { turnstileSiteKey } from "@/lib/turnstile";
import { lookupMeeting } from "./actions";
import { SubmitForm } from "./submit-form";

export const metadata: Metadata = { title: "New / Updated Meeting Form", robots: { index: true } };

async function Form({ searchParams }: { searchParams: PageProps<"/submit">["searchParams"] }) {
  await connection();
  // ?slug= (the feed's feedback_url), or ?meeting= from older links.
  const params = await searchParams;
  const value = params.slug ?? params.meeting;
  const slug = typeof value === "string" ? value : undefined;
  const active = db.select().from(schema.meetings).where(isNull(schema.meetings.archivedAt)).all();
  const typesInUse = [...new Set(active.flatMap((m) => m.types))];
  const meetings = active
    .map((m) => ({ slug: m.slug, label: `${m.name} — ${dayName(m.day)} ${formatTime(m.time)}` }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const initialData = slug ? await lookupMeeting(slug) : null;
  return (
    <SubmitForm
      meetings={meetings}
      typesInUse={typesInUse}
      initialSlug={initialData ? slug : undefined}
      initialData={initialData}
      turnstileSiteKey={turnstileSiteKey()}
    />
  );
}

export default function SubmitPage(props: PageProps<"/submit">) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1>New / Updated Meeting Form</h1>
      <p className="mb-6 mt-1 text-sm text-stone-600">
        Santa Clara County Intergroup Central Office. Use this form to add a meeting, update a meeting&apos;s details, or let us know a meeting has closed.
      </p>
      <Suspense fallback={<p className="text-sm text-stone-500">Loading…</p>}>
        <Form searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
