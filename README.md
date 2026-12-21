# FITZONE – Gym & Fitness Club

> **Train Hard. Eat Smart. Stay Strong.**

A complete, commercial-grade gym advertisement website built with **HTML5, CSS3, and Vanilla JavaScript (ES6+)** — paired with a zero-dependency **Node.js + SQLite backend** featuring **Admin Login Authentication** and persistent **Online Membership Registration & Enquiry Storage**.

No React, Angular, Vue, Bootstrap, or Tailwind CSS is used on the frontend, and no `npm install` is required to run the backend on Node.js 22+ / 26+.

---

## Project Structure

```text
fitzone-gym/
├── index.html                  # Complete 15-section single-page gym website
├── admin.html                  # Protected Admin Login & Dashboard portal
├── README.md                   # Documentation
├── robots.txt                  # Search engine directives
├── sitemap.xml                 # SEO sitemap placeholder
├── vercel.json                 # Vercel deployment & security headers
│
├── css/
│   ├── style.css               # Design system tokens, sections & components
│   ├── animations.css          # Reveal animations & reduced-motion rules
│   ├── responsive.css          # Breakpoints (320px to 1920px+)
│   └── admin.css               # Admin login & dashboard styles
│
├── js/
│   ├── config.js               # Centralized editable business & content config
│   ├── icons.js                # Crisp inline Lucide-style SVG icons
│   ├── navigation.js           # Sticky header, active spy & mobile drawer
│   ├── filters.js              # Workout/nutrition filters, modals, carousel & FAQ
│   ├── gallery.js              # Gallery filtering, lightbox & video modal
│   ├── contact.js              # Enquiry & online registration validation/submission
│   ├── admin.js                # Authenticated Admin Portal client
│   └── main.js                 # Section renderer, counters, WhatsApp & reveals
│
├── services/
│   └── enquiry-service.js      # API client (auto-detects Live vs Demo Preview mode)
│
├── server/
│   ├── server.js               # Zero-dependency Node HTTP server & REST API
│   ├── db.js                   # Native node:sqlite schema & initialization
│   ├── auth.js                 # Salted scrypt hashing, sessions & rate limiting
│   └── validation.js           # Input validation & CSV formula sanitization
│
├── supabase/
│   └── schema.sql              # Ready-to-run PostgreSQL + RLS migration schema
│
└── assets/
    ├── images/                 # Locally generated cohesive gym photography
    ├── logo/fitzone-mark.svg   # Brand mark & favicon
    ├── videos/                 # Place authorized MP4/WebM video clips here
    └── icons/
```

---

## Quick Start (Full-Stack with Admin Login & Online Registration Storage)

Requires **Node.js 22+** (verified on **Node.js v26.15.0** with built-in `node:sqlite`).

1. Open a terminal inside `fitzone-gym/`.
2. Start the server:

```powershell
node server/server.js
```

3. Open in your browser:
   - **Public Website:** `http://127.0.0.1:3000/`
   - **Admin Portal:** `http://127.0.0.1:3000/admin`

### Admin Credentials (First Run)

On first launch, `server/db.js` automatically creates `server/data/fitzone.db` and bootstraps an administrator account:

- **Email:** `admin@fitzone.local` (override with `FITZONE_ADMIN_EMAIL`)
- **Password:** `Fitzone@2026` (override with `FITZONE_ADMIN_PASSWORD`)

> **Important Security Note:** Change the default password immediately inside **Admin Portal → Security & Activity Log**, or set `FITZONE_ADMIN_PASSWORD` in your environment before deploying.

### Optional Custom Port / Database Path

```powershell
$env:PORT="4000"
$env:FITZONE_ADMIN_EMAIL="owner@yourgym.com"
$env:FITZONE_ADMIN_PASSWORD="YourStrongPassword!123"
node server/server.js
```

---

## Static-Only Preview (No Backend)

You can also open `index.html` using VS Code Live Server or deploy the frontend to **Vercel**, **Netlify**, or **GitHub Pages**.

When no backend is reachable at `/api/health`:
- The site switches honestly to **Demo Preview Mode**.
- Contact enquiries and online registration forms still validate input, and explicitly inform visitors that submissions were **not delivered/stored** until a backend is connected.

---

## REST API Overview

| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Health check used by frontend status pill |
| `POST` | `/api/enquiries` | Public | Submit contact enquiry (honeypot + duplicate guard) |
| `POST` | `/api/registrations` | Public | Submit online membership registration (`FZ-MEM-...`) |
| `POST` | `/api/auth/login` | Public | Admin login (rate-limited, HttpOnly session cookie) |
| `POST` | `/api/auth/logout` | Session | Revoke current session and clear cookie |
| `GET` | `/api/auth/me` | Admin | Fetch authenticated admin profile |
| `POST` | `/api/auth/change-password` | Admin | Update password & revoke other sessions |
| `GET` | `/api/admin/stats` | Admin | KPI summary metrics & audit log |
| `GET` | `/api/registrations` | Admin | List/search/filter online registrations |
| `PATCH` | `/api/registrations/:id` | Admin | Update status, payment verification, or notes |
| `DELETE` | `/api/registrations/:id` | Admin | Delete registration |
| `GET` | `/api/registrations/export` | Admin | Download sanitized CSV export |
| `GET` | `/api/enquiries` | Admin | List/search/filter contact enquiries |
| `PATCH` | `/api/enquiries/:id` | Admin | Update enquiry status or follow-up notes |
| `DELETE` | `/api/enquiries/:id` | Admin | Delete enquiry |
| `GET` | `/api/enquiries/export` | Admin | Download sanitized CSV export |

Security highlights:
- Salted `crypto.scryptSync` password hashing with `crypto.timingSafeEqual`.
- SHA-256 hashed session tokens stored in SQLite (raw tokens are never persisted).
- HttpOnly, `SameSite=Lax` cookies (`Secure` enabled automatically in production/HTTPS).
- Parameterized SQL queries across every database call.
- Strict path-traversal protection blocking access to `/server`, `/supabase`, `.db`, and dotfiles.
- CSV formula-injection neutralization on exports.

---

## Content Customization

Edit **`js/config.js`** to update all business-specific information without modifying core code:
- Brand name, tagline, address, phone, email, opening hours
- `contact.whatsappNumber` (leave empty to keep WhatsApp button disabled with config tooltip)
- `contact.googleMapsEmbedUrl`
- Social media URLs
- Membership plans and verified pricing
- Gym statistics (`numericValue` must be a valid number to activate animated counters)
- Workout programs, nutrition menu items & verified macros
- Trainer profiles, gallery images, video file paths, verified testimonials & FAQs

---

## Future Supabase Migration

`supabase/schema.sql` contains ready-to-run PostgreSQL tables (`enquiries` and `registrations`) with **Row Level Security (RLS)** policies permitting public inserts while restricting reads/updates/deletes exclusively to authenticated admins (`app_metadata.role = 'admin'`).

Never expose Supabase `service_role` keys or database passwords in frontend JavaScript.

---

## Testing Summary (Verified)

- **JavaScript Syntax Check:** All 13 frontend and backend `.js` files passed `node --check` cleanly.
- **Automated Backend & Security Integration Suite:** Passed all checks against a live temporary SQLite server instance:
  - Static serving (`/`, `/admin`, hero JPEG image)
  - 403 blocking of `/server/*`, `/supabase/*`, and dotfiles
  - 401 enforcement on unauthenticated admin endpoints
  - Validation rejection (400), persistence (201), and duplicate throttling (429) for enquiries and online registrations
  - Admin login failure (401) and success (200) with HttpOnly cookie
  - Stats accuracy, `PATCH` status/payment updates, CSV export formula-injection sanitization, `DELETE`, and session revocation on logout
- **Local Asset Verification:** All referenced local image & SVG paths in `index.html`, `admin.html`, and `js/config.js` exist on disk.

### Known Limitations / Items to Configure Before Commercial Launch
- **External Nutrition Photos:** Nutrition cards use Unsplash URLs with an automatic inline SVG fallback if offline or blocked. Replace with locally hosted food photos in `assets/images/nutrition/` for full offline parity.
- **Video Clips:** No MP4 video files are bundled in `assets/videos/`; add authorized clips and set `videoUrl` in `js/config.js`.
- **Placeholders:** Membership prices, club statistics, contact details, trainer profiles, testimonial quotes, and legal text are intentionally marked as editable placeholders so no fabricated business claims are presented.
- **Browser Visual/Lighthouse Audit:** Manual interactive testing in a browser across 320px–1920px viewports and Lighthouse scoring have not been run in this environment; verify visually after setting your business content.
