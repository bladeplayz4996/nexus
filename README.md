# NEXUS — One Bot. Complete Server Management.

NEXUS is a modular Discord.js v14 bot, PostgreSQL database, Express API and responsive React dashboard. This release builds on the earlier NEXUS project and completes several workflows that were previously only foundations: CAPTCHA-style verification, structural backup restoration, persistent anti-nuke counters, ticket claim/close/transcript/reopen, economy risk games, calendar reminders, scheduled announcements, dashboard operations editors and queued bot-side backup jobs.

**This is a substantial development build, not a claim of production certification.** Discord API permissions, third-party provider availability, the configured PostgreSQL server and actual guild behavior must be validated in a staging server before production use.

## Technology

- Node.js 22+, JavaScript ES modules
- Discord.js v14
- React 19, Vite and Tailwind CSS
- Express 5 REST API, Discord OAuth2 and PostgreSQL-backed sessions
- PostgreSQL 15+ as the single source of truth
- Docker Compose deployment

MongoDB is intentionally not included: the current system is relational and PostgreSQL JSONB covers flexible configuration without introducing a second source of truth.

## What's included

### Bot and commands

- Slash-command registration, centralized command handler, permission checks, role hierarchy checks and Nexus-branded embeds.
- Moderation: ban, softban, kick, timeout, unban, warnings, case history, purge and slowmode.
- Leveling: message XP, configurable cooldown/range, rank, leaderboard and admin XP adjustments.
- Economy: wallet/bank, daily/work cooldowns, transfers, deposits, withdrawals, shop, inventory, slots, 50/50 betting, crime, hunting, fishing and robbery. All game currency is virtual and stored transactionally.
- Ticket panel with private channels, support-role access, claim, close, transcript persistence (up to 1,000 fetched messages), transcript-channel TXT delivery and reopen.
- Giveaways with persistent entries and timed winner selection.
- CAPTCHA-style arithmetic verification with hashed answer storage, expiry and attempt limits. This is an in-Discord challenge, not an image CAPTCHA or external identity verification.
- Structural backup snapshots of server settings, roles, restorable channel types, permission overwrites, emojis, stickers and the ban list where the bot has Ban Members permission. Restore recreates supported resources and maps old role/channel IDs to new IDs.
- Persistent anti-nuke action windows, incident records, alerts and configurable log/timeout/quarantine/kick/ban responses for monitored audit-log events.
- Anti-raid join threshold, automod, honeypot, role tools, reaction roles, welcome/leave/boost messages, tags, forms, birthdays, starboard, temporary voice, voice-text linking, auto threads and social feeds.
- Fun/media: joke, meme, cat, dog, 8-ball, coin flip, dice, choose, love calculator, Truth or Dare, Rock Paper Scissors, Tic-Tac-Toe, Connect Four, Trivia and Word Guess. Multiplayer board sessions are persisted in PostgreSQL and have turn validation/expiry.

### Dashboard

- Discord OAuth2 login, server detection and server-side permission validation.
- Persistent PostgreSQL dashboard state: last selected server, section, page and sidebar preference are restored after login, subject to current access checks.
- Responsive dark/violet Nexus interface, searchable navigation, module configuration and embed builder.
- Dedicated content managers for forms, calendar events, tags and templates.
- Operations Studio pages for backup creation/restore jobs, security incidents, ticket activity, shop item CRUD and scheduled announcements.
- Scheduled calendar reminders and announcements are delivered by the running bot scheduler.
- Dashboard backup actions are queued in PostgreSQL and executed by the bot process; the dashboard API does not hold Discord bot credentials.

### Database and persistence

- Numbered transactional migrations are applied once and recorded in `schema_migrations`.
- Server settings, module configs, moderation cases, warnings, XP, economy ledger, cooldowns, inventory, tickets, giveaway entries, backup snapshots, restore reports, verification challenges, security incidents, scheduled announcements, calendar reminder state, queued bot jobs and dashboard navigation are persisted in PostgreSQL.
- Per-guild data is scoped by guild ID. Discord snowflakes are stored as text.

## Backup and restore limitations

Discord does not permit a bot to preserve resource snowflake IDs or fully clone every server object. NEXUS restores supported guild settings, roles, channel structures and permission overwrites, plus emojis/stickers where the bot has permissions. Restored resources receive new IDs. Messages, thread history, webhooks, integrations, invites, onboarding state, scheduled events and third-party application data are not recreated. Managed roles cannot be restored by a bot. Review the restore report and the server after every restore.

## Anti-nuke limitations

Anti-nuke is defense-in-depth, not a guarantee. It depends on Discord audit-log delivery, `View Audit Log`, bot permissions and role hierarchy. It monitors the event types listed in `docs/SECURITY_MODEL.md`; Discord may deliver incomplete/late audit entries, and no bot can guarantee prevention of every destructive action. Test response thresholds with a trusted staging server and keep the server owner/trusted IDs configured.

## Setup

1. Create a Discord application and bot in the Discord Developer Portal.
2. Enable **Server Members Intent** and **Message Content Intent** for the modules that need them. Grant only the bot permissions required by enabled features, including View Audit Log if using anti-nuke.
3. Create a PostgreSQL database and database user.
4. Copy `.env.example` to `.env` and fill in real values. Never commit `.env`.
5. Register the exact OAuth redirect URL in the Discord Developer Portal.
6. Install dependencies and apply migrations:

```bash
npm install
npm run db:migrate
npm run deploy:commands
```

7. Start the bot, API and dashboard in separate terminals:

```bash
npm run dev:bot
npm run dev:api
npm run dev:web
```

Open `http://localhost:5173`.

## Environment

See `.env.example`. Required values include `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_REDIRECT_URI`, `DATABASE_URL` and a random `SESSION_SECRET` of at least 32 characters. Production requires HTTPS, `COOKIE_SECURE=true`, the correct `WEB_ORIGIN`, a reverse proxy and durable PostgreSQL storage.

## Docker

Set the secrets in `.env`, then run:

```bash
docker compose up --build
```

The API serves the built dashboard from `dist/dashboard`. Put it behind HTTPS. Persist the PostgreSQL volume and maintain off-host database backups independently of Discord structural snapshots.

## Important Discord constraints

- Role assignment and moderation are limited by Discord permissions and role hierarchy.
- Bulk delete cannot remove messages older than 14 days through the bulk-delete endpoint.
- OAuth server selection is revalidated on every protected API request; saved dashboard state never grants access.
- Scheduled reminders, announcements and backup jobs require the bot process to be online.
- External media/social-feed providers can change or become unavailable.
- A backup restore is additive and creates new resources; it does not delete the current server structure.

## Documentation

- `docs/MASTER_SPECIFICATION.txt` — preserved original project brief.
- `docs/FEATURE_MATRIX.md` — implementation status and limits.
- `docs/COMMAND_REFERENCE.md` — slash command catalogue.
- `docs/DATABASE.md` — database tables and migrations.
- `docs/DASHBOARD_API.md` — API routes.
- `docs/SECURITY_MODEL.md` — trust boundaries and security limits.
- `docs/DEPLOYMENT_CHECKLIST.md` — setup and production checklist.
- `docs/VARIABLE_REFERENCE.md` — message variables.

## Render deployment (two commands)

Deploy as one Render Web Service. The API serves the compiled dashboard, and the start script launches the API and Discord bot together after applying PostgreSQL migrations.

**Build Command**
```bash
npm install --include=dev && npm run build
```

**Start Command**
```bash
npm start
```

Set the environment variables listed in `.env.example` and the Render deployment section of `DEVELOPMENT_GUIDE.md`. Render supplies `PORT`; the API binds to `0.0.0.0`. Configure the Render health check as `/health`. Use an always-on instance for a continuously connected Discord bot. Register slash commands once with `npm run deploy:commands` from Render Shell after the first deployment and whenever command definitions change.
