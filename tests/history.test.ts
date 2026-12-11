// The change history shows ids of other records (group, location, region) by name.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { db, schema } from "@/lib/db";
import { ensureRegion } from "@/lib/regions";
import { HistoryList } from "@/components/history-list";

describe("history", () => {
  it("shows groups, locations and regions by name, linking to groups and locations", () => {
    const group = db.insert(schema.groups).values({ name: "History Group" }).returning().get().id;
    const location = db.insert(schema.locations).values({ name: "History Hall", formattedAddress: "1 History St, San Jose, CA" }).returning().get().id;
    const region = ensureRegion("San Jose > History Hills")!;
    const meetingId = 990001;
    db.insert(schema.changes)
      .values({
        entityType: "meeting",
        entityId: meetingId,
        action: "update",
        diff: { groupId: [null, group], locationId: [999999, location], regionId: [null, region] },
      })
      .run();

    const html = renderToStaticMarkup(createElement(HistoryList, { entityType: "meeting", entityId: meetingId }));
    expect(html).toContain(`href="/groups/${group}"`);
    expect(html).toContain("History Group");
    expect(html).toContain(`href="/locations/${location}"`);
    expect(html).toContain("History Hall");
    expect(html).toContain("San Jose &gt; History Hills");
    expect(html).toContain("location #999999"); // a location that no longer exists
    expect(html).not.toContain("groupId");
    expect(html).not.toContain("locationId");
    expect(html).not.toContain("regionId");
  });
});
