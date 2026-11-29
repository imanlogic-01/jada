# JADA — official website

Next.js site with a built-in editor at `/admin`, so content can be updated without touching code.

- **Public site:** a cinematic intro, the horizontal-scroll homepage (hero photo, full-screen muted film, upcoming live shows, release, visuals and more), the Gallery (`/gallery`), the Journal (`/journal`) and a Book JADA request form. Pages are static and regenerate the moment something is saved in the editor.
- **Editor (`/admin`):** list upcoming live shows with dates and ticket links (past shows drop off by themselves), edit every homepage section, swap images and the film by drag and drop, manage the gallery (bulk photo/video upload, captions, categories, order), write Journal posts (drafts and published), manage booking requests, and set SEO and share images per page.
- **Stack:** Next.js 16 (App Router) · Clerk (sign-in, one editor account) · Neon Postgres (content) · Cloudflare R2 (uploaded images and videos) · Vercel.

## Environment variables

Set these in Vercel → Project → Settings → Environment Variables (see `.env.example`).

| Variable | Where to find it |
| --- | --- |
| `DATABASE_URL` | Added automatically when Neon is connected (Vercel → Storage → Neon). `DATABASE_URL_UNPOOLED`, if present, is used for setup. |
| `R2_ACCOUNT_ID` | Cloudflare dashboard → R2 → Account details |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Cloudflare → R2 → Manage API tokens → an *Object Read & Write* token for the `jada-media` bucket |
| `R2_PUBLIC_URL` | The bucket's public address, e.g. `https://pub-….r2.dev` or a custom domain (no trailing slash) |
| `R2_BUCKET` | Optional. Defaults to `jada-media` |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Clerk → your app → API keys |
| `CLERK_ADMIN_USER_ID` | The editor's Clerk user ID (see below) |
| `NEXT_PUBLIC_BREVO_FORM_ACTION` | Optional. JADA's Brevo form is already built in (`lib/site/constants.ts`); set this only to switch to a different form. The value is the `action` URL from a Brevo subscription form (Brevo → Contacts → Forms → Share → Embed HTML), e.g. `https://…sibforms.com/serve/…` |
| `RESEND_API_KEY`, `BOOKING_NOTIFY_TO`, `BOOKING_NOTIFY_FROM` | Optional. Emails each booking request to the team via Resend |

The site's address, `https://www.jadaukofficial.com`, is set in `lib/site/constants.ts` and used for the sitemap, canonical links, share images and event data. Visits to `jadaukofficial.com` and `jada-taupe.vercel.app` redirect there (`next.config.ts`).

### Making the one editor account

1. In Clerk, turn off public sign-ups (Configure → Restrictions → Sign-up mode: Restricted) and invite the editor, or create their user.
2. Sign in at `/admin/sign-in`. The first time, the page shows the account's user ID.
3. Add it as `CLERK_ADMIN_USER_ID` in Vercel and redeploy. Every other account is refused.

## Database (Neon)

Nothing to run by hand: every build starts with `scripts/migrate.mjs`, which applies new files in `db/migrations` once each (tracked in `jada_migrations`) and then loads `db/seed.sql`, the starting copy for any section or SEO row that doesn't exist yet. Edits made in `/admin` are never overwritten.

- Only the Next.js server connects to the database. Public pages read published content; drafts, future-dated posts and booking requests stay private. Every write goes through a server action that checks the Clerk admin first.
- To change the schema, add the next numbered file to `db/migrations`.
- `npx tsx scripts/seed-sql.ts > db/seed.sql` regenerates the seed from `lib/content/sections.ts`.

## Uploads (Cloudflare R2)

Images (up to 8 MB) and videos (MP4/WebM, up to 50 MB) go straight from the browser to the `jada-media` bucket through one-time signed URLs, so they never pass through Vercel. The bucket needs:

1. **Public access** (R2 → bucket → Settings → Public access: the r2.dev URL or a custom domain). That address is `R2_PUBLIC_URL`.
2. **A CORS rule** so the editor can upload from the site (R2 → bucket → Settings → CORS policy):

```json
[
  {
    "AllowedOrigins": ["https://www.jadaukofficial.com"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["content-type"],
    "MaxAgeSeconds": 3600
  }
]
```

## Local development

```bash
npm install
cp .env.example .env.local   # fill in the keys
npm run dev
```

`npm run lint`, `npm run typecheck` and `npm run build` should all pass before deploying.

## Where things live

```
app/(site)/          public pages (homepage, journal) and site.css
app/admin/           editor: sign-in, overview, sections, journal, bookings, SEO
components/site/     homepage sections, horizontal scroll, booking form
components/admin/    form fields, image dropzone, rich text editor, save bar
lib/content/         content model and validation shared by editor and server
lib/actions/         server actions (save, upload, publish, bookings)
proxy.ts             runs Clerk on /admin only
```
