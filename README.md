# Simple Pic Contest

A full-screen dark-themed web app for running a Minecraft screenshot/art contest:
- Public carousel showcase of approved submissions
- Submission modal with configurable required participant fields
- Admin moderation panel with login, approval workflow, and data controls

## Run With Docker Compose

Create a local `.env` file (optional, for custom admin credentials):

```bash
cp .env.example .env
```

Start the app:

```bash
docker compose up --build
```

Open: `http://localhost:4173`

## What The App Does

- Full-screen landing page with a large rotating carousel
- Center-focused carousel card with manual controls (previous/next/pause)
- `JOIN CONTEST` submission modal with:
  - Configurable required participant fields:
    - Mail
    - Discord
    - Nickname
    - Minecraft
    - League of Legends
    - World of Warcraft
    - Overwatch
    - Counter-Strike
  - Image upload
  - Privacy policy consent checkbox
  - Success popup after submit
- Public view only shows approved submissions
- Admin page at `/admin` for moderation:
  - Login with username/password
  - Optional "Remember me" session cookie
  - Separate lists for pending and approved submissions
  - Actions: `Approve`, `Remove`, and `Delete All Data`
  - Settings tab for data controller name, contact, full policy text, and required participant fields
  - Scheduled date/time for automatic total wipe of all submissions
- Privacy page at `/privacy`

## Admin Credentials

- Set via environment variables:
  - `ADMIN_USERNAME`
  - `ADMIN_PASSWORD`
- Defaults (if not overridden):
  - Username: `admin`
  - Password: `password`

## Data Storage

- Entries are stored in `/app/data/entries.json`
- Uploaded images are stored in `/app/data/uploads`
- Settings are stored in `/app/data/settings.json`
- Docker volume `contest_data` persists data between container restarts
