# ZOVAC 50/50 Campaign Tracker

Run from this directory with Python 3.

```sh
python3 server.py
```

Open http://127.0.0.1:8765. Keep the terminal running while using the tracker. The app creates `campaign.sqlite3` beside the server script. It is a single-computer workspace with no account or cloud sync. The browser requests the typefaces from Google Fonts and uses system fonts if unavailable. Keep the database and downloads private.

- **Companies** starts with a one-field inbox. Open a company to add founder research, LinkedIn profile, outreach stage, acquisition touches and follow-up. Use **Log activity** to keep dated conversations under the company. LinkedIn actions are manual.
- **Challenges** records qualification, scope, delivery, measurement and permission. Verified completion requires an outcome, evidence reference and verification date. The milestone display counts these verified completions.
- **Content** records the production stream, source challenge, publication, permissions, attribution and performance.
- **Overview** shows verified milestones and the follow-up queue. Assign a date to surface a next action here.
- **Data & backups** imports public form submissions from the private Sheet. Open its **Challenges** tab and download it as CSV, then choose it in the tracker. Reimports skip existing fingerprints. Import keeps the original submission on the challenge, including attribution and consent. Existing company matches use company name. Intake syncing is manual.
- Download a backup regularly and keep a private second copy. To restore without replacing the current database, stop the server and start it with a new path, for example `ZOVAC_TRACKER_DB=restored.sqlite3 python3 server.py`. Open **Data & backups** and select the JSON backup. Restore is available when the target database is empty.

The public landing page deploys from its own directory. Keep the tracker and its data outside the public site.
