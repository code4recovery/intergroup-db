import type { Metadata } from "next";
import Script from "next/script";

export const metadata: Metadata = { title: "Demo" };

/**
 * The live feed (/meetings.json) in TSML UI, the meeting finder the public website uses, to see
 * changes the way visitors will. Meeting pages open at /demo#/<slug>.
 */
export default function DemoPage() {
  return (
    <main className="w-full">
      <p className="bg-stone-100 px-4 py-2 text-center text-sm text-stone-600">
        Demo: TSML UI, as it will look on the public website.
      </p>
      <div id="tsml-ui" data-src="/meetings.json" data-timezone="America/Los_Angeles" />
      {/* TSML UI reads its settings from this global, so it has to be set before app.js runs. */}
      <Script id="tsml-ui-config" strategy="afterInteractive">
        {`
          var tsml_react_config = {
            group_id_link_pattern: 'https://www.cnca06.org/group-lookup?group_id=%group_id%',
          };
        `}
      </Script>
      <Script src="https://tsml-ui.code4recovery.org/app.js" strategy="afterInteractive" />
    </main>
  );
}
