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

Every outside service is optional locally (see `.env.example`):

| Without… | What happens |
| --- | --- |
| `RESEND_API_KEY` | Emails (sign-in links, request alerts) print to the console |
| `GOOGLE_MAPS_API_KEY` / `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | No address lookup; enter coordinates by hand, map is OpenStreetMap |
| Turnstile keys | The public form skips the spam check (the honeypot field still applies) |
| Tigris (`BUCKET_NAME`, `AWS_*`) | The feed is written to `data/feed/meetings.json` only |
| `AIRTABLE_*` | `npm run sync:area` does nothing |

## Checks and tests

```bash
npm run lint
npm run typecheck
npm test              # or npm run test:watch
npm run build
```

Tests (`tests/`, Vitest) cover the import's clean-up rules, meeting types and languages, list paging,
and, against a throwaway database, the meeting form's validation, saving and history, approving a
public request, and the feed. They never touch `data/` or any outside service (`tests/setup.ts`).
GitHub Actions runs all four checks on every pull request and push to `main`
(`.github/workflows/ci.yml`).

## Pages

- `/`: sign in by email link; signed-in users go to `/meetings`
- `/meetings`: search and filter by day, region or type; add, edit, archive and restore
- `/groups`: each group's meetings, private intergroup contacts and Area record
- `/locations`: saved locations (unique by formatted address) with map pins
- `/requests`: review queue for public submissions: approve, edit then approve, or decline
- `/history`: who changed what, and when
- `/users`: admins add and remove editors
- `/submit`: the public New / Updated Meeting Form (`/submit?meeting=<slug>` pre-fills a meeting)
- `/meetings.json`: live preview of the feed

## Importing from the Google Sheet

```bash
npm run import -- --dry-run         # show what would be created and every normalization
npm run import -- --reset           # replace meetings, groups and locations
npm run import -- --reset --force   # …even if editors have made changes (they are lost)
npm run import -- path/to/file.csv  # import a downloaded CSV instead
```

Normalization:

- **Groups** are unique by name, ignoring case, spacing and punctuation ("Forged From Adversity" = "Forged from Adversity").
- **Groups are inferred** for meetings with an empty Group column when the same meeting name repeats at no more than one address and one online link (format suffixes like "-- Online" are ignored, so "10:10 Group -- In Person" and "10:10 Group -- Online" join one "10:10 Group"). Names used at several different places (e.g. "Grupo Buena Voluntad") are left ungrouped. The import report (`--dry-run`) lists every inferred group so they can be checked.
- **Locations** are unique by formatted address. When rows disagree, the most common location name and coordinates win, and the most specific region wins ("San Jose > South San Jose" over "San Jose").
- **Online-only meetings** (location "Online Meeting" or a city-only address like "San Jose, CA, USA") have no location; the approximate city and region stay on the meeting.
- **Regions** are cleaned ("San Jose>East San Jose", "Los gatos", "Holister", and bare "Willow Glen" → "San Jose > Willow Glen").
- **Types** are matched case-insensitively to Meeting Guide codes; days and names are trimmed; notes that are only punctuation ("`", "~") are dropped; existing slugs are kept so links don't break.

## Deploying to Fly.io

One machine with a 1 GB volume for the SQLite database (`fly.toml`). The image builds on Fly's
remote builder, so Docker isn't needed locally.

**First time**

```bash
fly apps create intergroup-db           # name must match `app` in fly.toml
fly volumes create data --region sjc --size 1 --yes
fly storage create --public -n intergroup-db-feed   # public Tigris bucket for the feed; sets BUCKET_NAME and AWS_* secrets
fly storage create -n intergroup-db-backups         # private bucket for backups; copy the keys it prints into the next command
fly secrets set BACKUP_BUCKET_NAME=intergroup-db-backups BACKUP_ACCESS_KEY_ID=… BACKUP_SECRET_ACCESS_KEY=… \
  RESEND_API_KEY=… EMAIL_FROM="Meeting Database <noreply@aasanjose.org>" OFFICE_EMAIL=… \
  GOOGLE_MAPS_API_KEY=… TURNSTILE_SECRET_KEY=… AIRTABLE_TOKEN=… AIRTABLE_BASE_ID=…
fly deploy --ha=false                   # one machine only: the database is on its volume
fly ssh console -C "npm run import"
fly ssh console -C "npm run user:add -- you@example.org 'Your Name' admin"
```

- Every secret is optional: without `RESEND_API_KEY`, sign-in links are printed to `fly logs`;
  without the backup keys the app runs without backups (the start script says so in the log).
- Public browser keys (Google Maps, Turnstile site key) go in `[build.args]` in `fly.toml`.
- The database is continuously backed up by Litestream to the private bucket; a fresh volume is
  restored from it automatically on start.
- Custom domains: `fly certs add db.aasanjose.org`, point DNS at the app, then change `APP_URL` in
  `fly.toml`. Point `feed.aasanjose.org` at the feed bucket (Tigris custom domain).

**After that**, pushes to `main` deploy automatically once the checks pass (`.github/workflows/ci.yml`).
Deploying needs a `FLY_API_TOKEN` repository secret:

```bash
fly tokens create deploy -x 999999h | gh secret set FLY_API_TOKEN
```

Or deploy by hand with `fly deploy`.

## Area Database

`npm run sync:area` reads group service records from the Area's Airtable (read-only token) and stores them on groups whose "GSO / Area service number" matches. The table and field names in `.env.example` are placeholders until access is granted.
