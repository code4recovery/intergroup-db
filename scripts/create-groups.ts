/**
 * Gives every active meeting without a group one: a new group with the meeting's name, or the group
 * that already has that name. Changes nothing unless you pass --apply. Run it once on a database from
 * before meetings needed a group; running it again only picks up meetings still without one. The names
 * that get a place added, and the meetings left to assign by hand, are listed in lib/missing-groups.ts.
 *
 *   npm run create-groups              # dry run: show what it would do
 *   npm run create-groups -- --apply
 */
import { publishFeed } from "../lib/feed";
import { applyMissingGroups, planMissingGroups } from "../lib/missing-groups";

const apply = process.argv.includes("--apply");

async function main() {
  const plan = planMissingGroups();
  const created = plan.groups.filter((g) => g.existingId === null);
  const joined = plan.groups.filter((g) => g.existingId !== null);
  const list = (groups: typeof plan.groups) => {
    for (const g of groups) console.log(`  ${g.name}  ←  ${g.meetings.map((m) => `#${m.id} ${m.name}, ${m.place}`).join("; ")}`);
  };

  console.log(`New groups (${created.length}):`);
  list(created);
  if (joined.length) {
    console.log(`\nExisting groups with the same name (${joined.length}):`);
    list(joined);
  }
  if (plan.unsure.length) {
    console.log(`\nLeft alone: pick a group on the meeting's page (${plan.unsure.length}):`);
    for (const { meeting, why } of plan.unsure) console.log(`  #${meeting.id} ${meeting.name}, ${meeting.place}: ${why}`);
  }

  if (!apply) return console.log("\nDry run: nothing changed. Add --apply to do this.");
  if (!plan.groups.length) return console.log("\nNothing to change.");

  applyMissingGroups(plan);
  console.log(`\nCreated ${created.length} groups and gave ${plan.groups.reduce((n, g) => n + g.meetings.length, 0)} meetings a group.`);
  const feed = await publishFeed();
  console.log(`Feed written with ${feed.count} meetings${feed.uploaded ? " and uploaded to Tigris" : " (local only)"}.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
