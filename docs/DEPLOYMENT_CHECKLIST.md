# NEXUS Deployment Checklist

## Before first start

- [ ] Node.js 22 or newer.
- [ ] Discord application and bot created.
- [ ] Server Members and Message Content privileged intents enabled only if required by configured features.
- [ ] Grant least-privilege bot permissions; anti-nuke needs View Audit Log and the relevant moderation/role permissions.
- [ ] Bot's highest role is above roles it must assign or manage.
- [ ] PostgreSQL database/user created.
- [ ] `.env` copied from `.env.example`; `SESSION_SECRET` is a random value at least 32 characters.
- [ ] OAuth redirect URL exactly matches the Developer Portal.
- [ ] `.env`, secrets and database dumps are excluded from source control.

## First start

```bash
npm install
npm run db:migrate
npm run deploy:commands
```

Run in separate terminals:

```bash
npm run dev:bot
npm run dev:api
npm run dev:web
```

Open `http://localhost:5173`.

## Production

- [ ] HTTPS and trusted reverse proxy configured.
- [ ] `COOKIE_SECURE=true`; `WEB_ORIGIN` matches the public origin.
- [ ] Durable PostgreSQL storage and encrypted off-host database backups.
- [ ] API/database network access restricted.
- [ ] Log rotation, monitoring and alerting configured.
- [ ] OAuth callback, session, CSRF and unauthorized-guild access checked.
- [ ] Bot role hierarchy, intents, channel permissions and View Audit Log tested.
- [ ] Each enabled module exercised in a private staging guild.
- [ ] Structural backup and restore run on a disposable staging server and restore report reviewed.
- [ ] Anti-nuke thresholds tuned with safe test actions; trusted users and server owner configured.
- [ ] Bot remains online for calendar reminders, scheduled announcements, automatic backups and dashboard-queued backup jobs.

## Persistent dashboard behavior

The last selected server, section, page and sidebar preference are stored per Discord user in PostgreSQL. On login the dashboard restores the saved location only if the current OAuth guild list still grants Manage Server/Administrator and Nexus is installed. Otherwise it returns to server selection.
