# Meeting Database

A login-protected editing system for the Santa Clara County Intergroup Central Office meeting list. Editors maintain meetings, groups, locations and private group contacts; the public submits new meetings and changes through a form that lands in a review queue. Every change republishes the public [Meeting Guide](https://github.com/code4recovery/spec) JSON feed as a standalone file in Tigris, so aasanjose.org/meetings and the Meeting Guide app keep working even when this app is offline.

Built with Next.js, SQLite and Drizzle; hosted on Fly.io.

## Local development

```bash
npm install
npm run import                     # pulls the Google Sheet into data/app.db
npm run user:add -- you@example.org "Your Name" admin
npm run dev
```

Open http://localhost:3000 and sign in with your email. Without `RESEND_API_KEY`, the sign-in link is printed in the terminal running `npm run dev`.

Address lookup (locations, and the city of online meetings) uses Code for Recovery's geocoding service,
[geo.code4recovery.org](https://github.com/code4recovery/geo), which needs no key. A new or changed address
is looked up when the field loses focus and again on the server, and can't be saved unless the service finds
it. `GEOCODER_URL=off` turns lookups off; latitude and longitude are then entered by hand.

Every outside service is optional locally (see `.env.example`):

| Without… | What happens |
| --- | --- |
| `RESEND_API_KEY` | Emails (sign-in links, request alerts) print to the console |
| Turnstile keys | The public form skips the spam check (the honeypot field still applies) |
| Tigris (`BUCKET_NAME`, `AWS_*`) | The feed is written to `data/feed/meetings.json` only |
| `AIRTABLE_*` | no Area import, so the service number field has no suggestions |

## Checks and tests

```bash
npm run lint
npm run typecheck
npm test              # or npm run test:watch
npm run build
```

Tests (`tests/`, Vitest) cover the import's clean-up rules, meeting types and languages, list paging,
and, against a throwaway database, the meeting form's validation, saving and history, geocoding and
required location fields (with a stand-in geocoder), approving a public request, deleting users, and the
feed. They never touch `data/` or any outside service (`tests/setup.ts`).
GitHub Actions runs all four checks on every pull request and push to `main`
(`.github/workflows/ci.yml`).

## Pages

- `/`: sign in by email link; signed-in users go to `/meetings`
- `/meetings`: search and filter by day, region or type; add, edit, archive and restore. Every
  meeting needs a group
- `/groups`: each group's meetings, private intergroup contacts, outreach visits and Area record
- `/locations`: saved locations (unique by formatted address) with map pins (OpenStreetMap). Staff can
  drag a pin up to 100 m from where the address puts it, e.g. to the right entrance
- `/requests`: review queue for public submissions: approve, edit then approve, or decline
- `/history`: who changed what, and when
- `/users`: admins add people and set each one's role (see [Roles](#roles)). Deleting someone with no history
  removes them for good; anyone else is soft deleted (struck through, and can be restored)
- `/submit`: the public New / Updated Meeting Form. `/submit?slug=<slug>` fills in a meeting (`?meeting=`
  also works); each meeting's `feedback_url` in the feed links there, using `APP_URL`
- `/meetings.json`: live preview of the feed
- `/demo`: public; the live feed in [TSML UI](https://tsml-ui.code4recovery.org), as the website shows it.
  `/demo#/<slug>` opens a meeting, which is where "View in demo" on a meeting's page goes

## Roles

| Role | Can do |
| --- | --- |
| Admin | everything, including managing users |
| Editor | everything but managing users |
| Outreach | see groups, log visits to them (and change or remove their own visits), and add contacts. No other pages, and no editing of groups, meetings, locations or existing contacts |

Rules live in `lib/roles.ts`; pages and actions enforce them with `requireUser`, `requireEditor` and
`requireAdmin` (`lib/auth.ts`). A new page or action that changes data should start with `requireEditor`.

## Importing from the Google Sheet

The sheet's first row must be its column names. If it isn't (for example after the sheet was sorted with
its header row), the import stops, says which row they're on, and changes nothing.

```bash
npm run import -- --dry-run         # show what would be created and every normalization
npm run import -- --reset           # replace meetings, groups and locations
npm run import -- --reset --force   # …even if editors have made changes (they are lost)
npm run import -- path/to/file.csv  # import a downloaded CSV instead
```

Normalization:

- **Groups** are unique by **Group ID** (the GSO / Area service number) when a row has one, otherwise by name, ignoring case, spacing and punctuation ("Forged From Adversity" = "Forged from Adversity"). A row that names a group but has no Group ID joins that name's ID when the name only ever appears with one. A group with an ID but no Group name is named from the Group Lookup column ("A Vision for You Group (San Jose) — 000044095" → "A Vision for You Group"). When one name has several IDs, each group gets its Area city (or failing that its ID) after the name. Groups whose ID is in the synced Area Database get their Area record right away.
- **Groups are inferred** for meetings with an empty Group column when the same meeting name repeats at no more than one address and one online link. Names are matched whole, so "10:10 Group -- In Person" and "10:10 Group -- Online" are two groups. Meetings with the same name but different Intergroup IDs stay apart, each group named with its ID ("Name (id12345)"). Names used at several different places (e.g. "Grupo Buena Voluntad") are left ungrouped. The import report (`--dry-run`) lists every inferred group so they can be checked.
- **Locations** are unique by formatted address. When rows disagree, the most common location name and coordinates win, and the most specific region wins ("San Jose > South San Jose" over "San Jose").
- **Online-only meetings** (location "Online Meeting" or a city-only address like "San Jose, CA, USA") have no location; the approximate city and region stay on the meeting.
- **Regions** are cleaned ("San Jose>East San Jose", "Los gatos", "Holister", and bare "Willow Glen" → "San Jose > Willow Glen").
- **Types** are matched case-insensitively to Meeting Guide codes; days and names are trimmed; notes that are only punctuation ("`", "~") are dropped; existing slugs are kept so links don't break.

Meetings can still come out of the import without a group. `npm run create-groups` lists a group for
each one, named after the meeting, and `npm run create-groups -- --apply` creates them.

## Deploying to Fly.io

One machine with a 1 GB volume for the SQLite database (`fly.toml`). The image builds on Fly's
remote builder, so Docker isn't needed locally.

**First time**

```bash
fly apps create intergroup-db --org aasanjose   # name must match `app` in fly.toml
fly volumes create data --region sjc --size 1 --yes
fly storage create --public -n aasanjose-db-feed   # public Tigris bucket for the feed; sets BUCKET_NAME and AWS_* secrets
(cd ~ && fly storage create -n aasanjose-db-backups --org aasanjose)  # private backup bucket; copy the keys it prints into the next command
fly secrets set BACKUP_BUCKET_NAME=aasanjose-db-backups BACKUP_ACCESS_KEY_ID=… BACKUP_SECRET_ACCESS_KEY=… \
  RESEND_API_KEY=… EMAIL_FROM="Meeting Database <noreply@aasanjose.org>" OFFICE_EMAIL=… \
  TURNSTILE_SITE_KEY=… TURNSTILE_SECRET_KEY=… AIRTABLE_TOKEN=… AIRTABLE_BASE_ID=…
fly deploy --ha=false                   # one machine only: the database is on its volume
fly ssh console -C "npm run import"
fly ssh console -C "npm run user:add -- you@example.org 'Your Name' admin"
```

- The app and both buckets belong to the `aasanjose` Fly organization, which needs a credit card on file: without one,
  Fly stops the machine every 5 minutes.
- Every secret is optional: without `RESEND_API_KEY`, sign-in links are printed to `fly logs`;
  without the backup keys the app runs without backups (the start script says so in the log).
- The Turnstile site key is read when pages are served, so it is set like the other secrets, with no rebuild.
- The database is continuously backed up by Litestream to the private bucket; a fresh volume is
  restored from it automatically on start.
- The backup bucket is created outside the project folder because Fly allows one bucket per app (the feed
  bucket). Its keys go in the `BACKUP_*` secrets, never `AWS_*`, which belong to the feed bucket.
- Custom domains: the app is at https://database.aasanjose.org (`fly certs add database.aasanjose.org`, a CNAME to
  `intergroup-db.fly.dev`, and `APP_URL` in `fly.toml`). The feed is at https://feed.aasanjose.org/meetings.json: a CNAME
  to `aasanjose-db-feed.t3.tigrisbucket.io` (DNS only, not proxied) and
  `fly storage update aasanjose-db-feed --custom-domain feed.aasanjose.org`. A new feed bucket also needs a CORS rule
  allowing `GET` and `HEAD` from any origin, so other websites can read the feed.

**After that**, pushes to `main` deploy automatically once the checks pass (`.github/workflows/ci.yml`).
Deploying needs a `FLY_API_TOKEN` repository secret:

```bash
fly tokens create deploy -x 999999h | gh secret set FLY_API_TOKEN
```

Or deploy by hand with `fly deploy`.

## Area Database

Once a day the server imports the Area's groups from Airtable (read-only token) into `area_groups`:
every group in districts 04, 40 and 17 that isn't marked Inactive (`AREA_DISTRICTS` in `lib/area.ts`).
The server checks hourly and when it starts, and imports when the last import is a day old.

- The group form's "GSO / Area service number" field suggests these groups by name, city or number,
  and shows the linked group's name and city.
- Each group whose service number matches gets the full Area record, shown on its page. Saving a new
  number links it right away.
- `npm run sync:area` imports now. Like the other `npm run` scripts, it reads `.env.local` when there is one.

## License

[MIT](LICENSE) © Code for Recovery
