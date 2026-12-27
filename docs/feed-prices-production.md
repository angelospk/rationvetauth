# Public feed prices

The app reads the public `feedPrices` collection through `/api/feed-prices`.
The collection is separate from `publicFeeds`, so a price update never changes
the nutrient table.

## PocketBase collection

Create the collection with the checked-in script. Run it once from the project
root. Credentials stay in the command environment and are never written to a
file.

```bash
export POCKETBASE_URL=https://rationvetauth.pockethost.io
read -r -p 'PocketBase admin email: ' POCKETBASE_ADMIN_EMAIL
read -r -s -p 'PocketBase admin password: ' POCKETBASE_ADMIN_PASSWORD; echo
export POCKETBASE_ADMIN_EMAIL POCKETBASE_ADMIN_PASSWORD
node scripts/create-feed-prices-collection.mjs
unset POCKETBASE_ADMIN_EMAIL POCKETBASE_ADMIN_PASSWORD
```

The script creates a collection named `feedPrices` with these fields.

| Field | Type | Settings |
| --- | --- | --- |
| `feed` | relation | `publicFeeds`, one record, required |
| `price` | number | required, min `0` |
| `currency` | text | max `3` |
| `unit` | text | max `16` |
| `source` | text | max `200` |
| `sourceUrl` | url | optional |
| `observedAt` | date | required |
| `active` | bool | default `true` |

Set list and view rules to an empty rule so the public app can read prices.
Leave create, update and delete rules locked for normal users. The updater uses
the PocketBase superuser API and never exposes its password to the browser.

Add a unique index on `feed` for one active record per public feed. If historical
prices are needed later, remove the index and add a separate `active` transition.

## Weekly updater

The GitHub Actions workflow runs every Monday at 04:17 UTC and can also run
manually. It reads a CSV or JSON source, matches rows by the public feed title,
and only creates or updates changed records. Invalid rows are skipped and
reported in the job output.

Add these repository secrets in GitHub.

```text
POCKETBASE_URL
POCKETBASE_ADMIN_EMAIL
POCKETBASE_ADMIN_PASSWORD
PRICE_SOURCE_URL
PRICE_SOURCE_FORMAT   # csv or json
```

Start with a source that gives permission to reuse prices. Do not scrape a
website that forbids automated access. The sample file shows the exact CSV
format. Replace it with the approved source before enabling the schedule.
