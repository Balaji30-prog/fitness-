# LEE Gym & Fitness Club

HTML, CSS and JavaScript gym website with a Node.js admin backend. All backend
data is stored in MongoDB Atlas.

## Cloud setup

1. Sign in to [MongoDB Atlas](https://cloud.mongodb.com/) and open your cluster.
2. Select **Connect → Drivers → Node.js** and copy the connection URI.
3. Copy `.env.example` to `.env`. Set `MONGODB_URI` to the URI, replacing the
   password placeholder with the URL-encoded database password. Set
   `MONGODB_DB=fitzone`.
4. Set `FITZONE_ADMIN_EMAIL` and `FITZONE_ADMIN_PASSWORD` to your chosen
   admin credentials. The password must be at least eight characters.
5. Run `npm install`, `npm run seed:site` and `npm start`.

The backend creates collections and indexes on first connection. The database
user needs read/write access to the `fitzone` database. Allow the application's
outbound IP in Atlas Network Access.

The default address is http://127.0.0.1:3000/ and the admin portal is at
http://127.0.0.1:3000/admin. Set `PORT` to change the port. Check
`/api/health` for `"storage":"mongodb"`.

Keep `.env` private. Never put the database URI or password in frontend code.
Use the Atlas SRV URI with TLS. The app will not start without `MONGODB_URI`.
Existing SQLite and PostgreSQL data is not imported.

## Features

- Membership registrations and contact enquiries
- Admin login, session management and password changes
- Search, status updates and CSV exports
- Dashboard statistics and audit logs
- Automatic registration confirmation emails and optional owner notifications through Resend

## Customization

Public content is read from Atlas through `/api/site-content`. The
`site_content` collection contains gym details, page copy, plans, programs,
trainers, nutrition, FAQs and gallery entries. Edit these documents in Atlas
Data Explorer to update the site. Each document has an `_id` identifying
the section and a `value` containing its content. The initial examples live in
`data/site-content.json`. Running `npm run seed:site` inserts missing sections
only and preserves existing edits.

## Cloudinary images

Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and
`CLOUDINARY_API_SECRET` in the private `.env` file. Then run
`npm run upload:media`. This uploads the configured image sources and records
their secure Cloudinary URLs in the Atlas `site_media` collection. The API
automatically uses those URLs when available. The original sources remain
available until uploaded. The command skips existing mappings on repeat runs.
Keep the API secret on the server and out of source control.

## Registration emails

For Gmail, set `OWNER_NOTIFICATION_EMAIL` in the private `.env` file to the
Gmail account that should receive registration notifications. Run
`npm run setup:gmail:web` and open http://127.0.0.1:3102/. Generate a
Google app password for that account and enter it in the local setup form.
The form verifies SMTP access before saving the settings. The development
server reloads email settings automatically. Google requires 2-Step
Verification for app passwords. Never paste the password into chat.

For hosted deployments, configure `EMAIL_PROVIDER=gmail`, `GMAIL_USER`,
`GMAIL_APP_PASSWORD`, `EMAIL_FROM` and `OWNER_NOTIFICATION_EMAIL` in the
hosting service's private environment settings.

Alternatively, for Resend

Set `RESEND_API_KEY` and `EMAIL_FROM` in the private `.env` file. Use a sender
on a domain verified in Resend, for example `LEE Gym <registrations@your-domain.com>`.
The Resend onboarding sender cannot deliver to arbitrary members. Set
`OWNER_NOTIFICATION_EMAIL` to receive owner notifications and member replies.
After restarting the server, a saved registration triggers a confirmation to
the member and an optional notification to the owner. Delivery failures and
skips are recorded in the audit log. Registration remains saved if email fails.
Member confirmations are limited to three per email address per hour.

## Tests

Run `node --test tests/*.test.js` for adapter tests. A live Atlas connection is
required to verify cloud connectivity and end-to-end storage.
