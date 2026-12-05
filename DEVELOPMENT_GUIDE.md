# NEXUS — Development & Startup Guide

**Project:** NEXUS Discord Bot + Dashboard  
**Release:** 1.3.0 development build  
**Purpose:** This document explains how to configure, start, update and troubleshoot the project. It is intended to sit beside `README.md` in the project root.

> **Important:** Never upload your real `.env`, Discord token, OAuth client secret, session secret or database password. The repository includes `.env.example`; create your own private `.env` file. Do not paste secrets into screenshots or support messages.

---

## 1. Requirements

Install these before starting:

- **Node.js 22 or newer** (npm is included with Node.js).
- **PostgreSQL 15 or newer**, running and reachable from the machine running NEXUS.
- A Discord application and bot created in the [Discord Developer Portal](https://discord.com/developers/applications).
- A Discord test server where you have Administrator access. Use a test server before enabling moderation, backup restore or anti-nuke in a real community.
- Git is optional; it is not required to run the ZIP.

Check versions:

```bash
node --version
npm --version
psql --version
```

The Node version should be `v22.x` or newer. The application uses PostgreSQL as its persistent database; MongoDB is not required.

## 2. Extract the project and open its root folder

Extract the ZIP. Open a terminal **inside the `NEXUS` folder**, the folder containing `package.json`.

Check that the terminal is in the correct directory:

```bash
# macOS / Linux
pwd
ls

# Windows PowerShell
Get-Location
Get-ChildItem
```

You should see `package.json`, `.env.example`, `bot/`, `dashboard/`, `database/` and `docs/`.

## 3. Create the environment file

Copy `.env.example` to `.env`.

```bash
# macOS / Linux
cp .env.example .env

# Windows PowerShell
Copy-Item .env.example .env
```

Open `.env` in a text editor and fill in the values:

| Variable | What to enter |
|---|---|
| `DISCORD_TOKEN` | Bot token from Developer Portal → Bot. Keep private. |
| `DISCORD_CLIENT_ID` | Application ID from Developer Portal → General Information. |
| `DISCORD_CLIENT_SECRET` | OAuth2 client secret. Keep private. |
| `DISCORD_REDIRECT_URI` | Exact callback URL registered in the Developer Portal. Local default: `http://localhost:3001/auth/discord/callback`. |
| `SESSION_SECRET` | Random secret, at least 32 characters. Generate with `openssl rand -base64 48`. |
| `DATABASE_URL` | PostgreSQL connection URL. Local example: `postgres://nexus:YOUR_DB_PASSWORD@localhost:5432/nexus`. |
| `DATABASE_SSL` | `false` for local PostgreSQL; configure `true` only when the database provider supplies a valid TLS certificate chain. |
| `POSTGRES_PASSWORD` | Strong password for the PostgreSQL Docker service. Required by Docker Compose. |
| `API_PORT` | Local API port fallback. Default is `3001`; Render injects `PORT` automatically. |
| `WEB_ORIGIN` | Browser origin allowed by the API. Local Vite default: `http://localhost:5173`. |
| `COOKIE_SECURE` | `false` for local HTTP; `true` behind HTTPS in production. |
| `BOT_STATUS` | Optional Discord bot activity text. |
| `LOG_LEVEL` | Logging verbosity, default `info`. |
| `TWITCH_CLIENT_ID` / `TWITCH_CLIENT_SECRET` | Optional Twitch app credentials for creator-feed integration. Leave blank if unused. |

### Generate a session secret

```bash
openssl rand -base64 48
```

Copy the output into `SESSION_SECRET`. Do not reuse the Discord token or database password as the session secret.

### PostgreSQL local database example

Create a database and user using a PostgreSQL administrator account. Example SQL (change the password):

```sql
CREATE USER nexus WITH PASSWORD 'REPLACE_WITH_A_LONG_RANDOM_PASSWORD';
CREATE DATABASE nexus OWNER nexus;
```

Then set `DATABASE_URL` to match that user, password, host, port and database. Ensure PostgreSQL is running before applying migrations.

## 4. Discord Developer Portal configuration

1. Open your application in the Developer Portal.
2. Under **Bot**, copy the bot token into `DISCORD_TOKEN`.
3. Under **OAuth2 → General**, copy the Client ID and Client Secret into `.env`.
4. Under **OAuth2 → Redirects**, add the exact value of `DISCORD_REDIRECT_URI`. It must match character-for-character, including scheme, port and path.
5. Under **Bot → Privileged Gateway Intents**, enable **Server Members Intent** and **Message Content Intent** if you intend to use features that require them. Enable only the intents needed by your deployment and verify current Discord approval requirements.
6. Invite the bot to your test server with the scopes `bot` and `applications.commands` and only the permissions required by the modules you enable.
7. For moderation, assign the bot a role above the roles it must manage. For anti-nuke audit monitoring, grant **View Audit Log** and carefully test the selected response permissions.

The OAuth callback used by this project is `/auth/discord/callback` on the API host.

## 5. Install packages and prepare the database

Run these commands from the project root:

```bash
npm install
npm run db:migrate
npm run deploy:commands
```

What they do:

- `npm install` installs the dependencies in `package.json`.
- `npm run db:migrate` creates the base schema and applies numbered SQL migrations once. It must be able to connect to PostgreSQL.
- `npm run deploy:commands` registers the slash-command definitions with Discord. Re-run it after changing command definitions.

If migration fails, do not start the bot and do not delete migration records manually. Read the PostgreSQL error, fix the database connection or SQL issue, then run the migration command again. Applied migrations are tracked in `schema_migrations`.

## 6. Start NEXUS locally (three processes)

Open **three terminals**, each in the project root.

**Terminal 1 — Discord bot:**

```bash
npm run dev:bot
```

**Terminal 2 — Dashboard API:**

```bash
npm run dev:api
```

**Terminal 3 — React/Vite dashboard:**

```bash
npm run dev:web
```

Open the dashboard at:

```text
http://localhost:5173
```

The API health endpoint is:

```text
http://localhost:3001/health
```

A successful health response is JSON containing `ok: true` and `service: "nexus-api"`. This checks that the HTTP API process is responding; it is not a full Discord gateway or database-readiness check.

To start all three development processes together instead, use:

```bash
npm run dev
```

Stop a process with `Ctrl+C`. For the combined `npm run dev` process, `concurrently -k` stops the other processes when one exits.

## 7. Production build and run

For Render with only two command fields, use the dedicated instructions in [Section 10](#10-deploy-on-render-with-only-build-and-start-commands). The root `npm start` command runs migrations and supervises both the API and Discord bot.

Build the dashboard bundle:

```bash
npm run build:web
```

The Vite output is written to `dist/dashboard`. The Express API serves this built directory as static content. In a production-style single-origin deployment, put the API behind HTTPS and route the public dashboard/API origin to it.

Start the bot and API as separate managed processes:

```bash
npm run start:bot
npm run start:api
```

Use a process manager or container orchestrator to restart crashed processes and collect logs. Do not expose PostgreSQL publicly.

### Docker Compose option

After completing `.env` and setting a strong `POSTGRES_PASSWORD`, run from the project root:

```bash
docker compose up --build
```

Compose starts PostgreSQL, runs migrations, then starts the bot and API. The API is published on host port `3001`. The dashboard is built into the image and served by the API. For this Docker layout, set `WEB_ORIGIN` to the public/browser origin of the API-served dashboard (for local default, `http://localhost:3001`) and set `DISCORD_REDIRECT_URI` to `http://localhost:3001/auth/discord/callback`.

Useful Docker commands:

```bash
docker compose ps
docker compose logs -f bot
docker compose logs -f api
docker compose logs -f postgres
docker compose down
```

`docker compose down` keeps the named database volume. **Do not** use `docker compose down -v` unless you intentionally want to delete the persisted database volume.

## 8. Ports, health route and proxy settings — where to edit

The local defaults are:

| Component | Default | Configuration location |
|---|---:|---|
| Dashboard dev server (Vite) | `5173` | `dashboard/interface/vite.config.js` → `server.port` and `preview.port` |
| Dashboard/API backend | `3001` locally | `.env` → `API_PORT`; production uses Render's injected `PORT` in `dashboard/api/server.js` |
| PostgreSQL | `5432` | `DATABASE_URL`; Docker's internal PostgreSQL service listens on `5432` |
| API health route | `/health` | `dashboard/api/server.js` |

If you change the API port from `3001`, update **all** relevant locations together:

1. `.env`: set `API_PORT=YOUR_PORT`.
2. `dashboard/interface/vite.config.js`: update the proxy target URLs for `/auth`, `/guilds`, `/dashboard-state` and `/health` from `http://localhost:3001` to the new API port.
3. `docker-compose.yml` if using Docker: update the API `ports` mapping and the public callback URL/`WEB_ORIGIN` to match the externally reachable port. The container's internal API port and `API_PORT` must agree.
4. `.env`: update `DISCORD_REDIRECT_URI` to the new externally reachable callback URL and register that exact URL in Discord Developer Portal.
5. `.env`: update `WEB_ORIGIN` to the actual browser origin. Do not set it to the API port in local Vite development; local Vite browser origin remains `http://localhost:5173`.

If you change the Vite port, update `dashboard/interface/vite.config.js` and `.env` `WEB_ORIGIN` to the new browser origin. The API CORS origin must match exactly.

### Health check customization

The current health endpoint is `GET /health` and returns a simple API liveness response. If you rename it, edit the route in `dashboard/api/server.js` and also update the Vite proxy entry in `dashboard/interface/vite.config.js`, external monitoring checks, and any reverse-proxy route. A liveness response alone does not prove Discord is logged in or that every database query is healthy.

## 9. Dashboard and database synchronization

- PostgreSQL is the persistent source of truth for server configuration, dashboard state and module data.
- The dashboard API validates the signed-in Discord user and re-checks that the user can manage the selected guild. A saved dashboard location does **not** grant permissions.
- The last selected guild/section/page is persisted in the database and restored after login only when the user still has access and the bot is present in that guild.
- The bot reads module configuration from PostgreSQL when processing relevant events/commands. The bot must be online for bot-side scheduled jobs and queued operations to execute.
- Keep the API and bot pointed at the **same** `DATABASE_URL`. If they use different databases, dashboard changes and bot behavior will appear out of sync.
- Run migrations before starting either process after an update.
- Do not edit SQL tables manually unless you understand the constraints and migration history. Add schema changes as a new numbered file in `database/migrations/`; do not rewrite an already-applied migration on a deployed database.

## 10. Updating the bot or dashboard

After replacing/updating source files:

```bash
npm install
npm run db:migrate
npm run deploy:commands
npm run build:web
```

Then restart the bot and API. `npm run deploy:commands` is needed when slash-command definitions change; it is not required for ordinary dashboard styling changes.

## 11. Troubleshooting

| Symptom | Checks |
|---|---|
| Bot exits saying `DISCORD_TOKEN` is missing | Confirm `.env` exists in the project root and the variable is filled in. |
| `Invalid token` / Discord login failure | Regenerate/copy the bot token; do not use Client Secret as the bot token. |
| Slash commands do not appear | Run `npm run deploy:commands`; check Application ID, token, bot invite scopes and Discord API response. |
| API exits about `SESSION_SECRET` | Set a random value of at least 32 characters. |
| OAuth redirect mismatch | The `.env` redirect URI and Developer Portal redirect must match exactly. |
| Dashboard API requests fail in local development | Confirm API is listening on `3001`, Vite on `5173`, and the proxy targets in `vite.config.js` are correct. |
| CORS errors | Set `WEB_ORIGIN` to the exact browser origin, including scheme and port. Restart the API after editing `.env`. |
| Database connection refused | Start PostgreSQL; verify host, port, database, username, password and `DATABASE_SSL`. |
| Dashboard changes do not affect bot | Verify bot and API use the same `DATABASE_URL`, run migrations, and confirm the relevant module is enabled and the bot is online. |
| Bot cannot assign a role | Move the bot role above the target role and grant Manage Roles. Managed/integration roles cannot be assigned by the bot. |
| Backup restore is incomplete | Read the restore report and Discord permission errors. Discord does not allow exact recreation of every resource or original snowflake ID. |
| Scheduled tasks do not run | Keep the bot process online; scheduler jobs execute in the bot process. |
| Cookie/login issues behind HTTPS proxy | Set `COOKIE_SECURE=true`, configure trusted HTTPS proxy correctly and ensure `WEB_ORIGIN`/redirect URI match the public domain. |

## 12. Before inviting real users — safety checklist

- [ ] Test in a disposable Discord server first.
- [ ] Keep `.env` private and rotate any secret that has been exposed.
- [ ] Use a strong database password and restrict database network access.
- [ ] Configure HTTPS before production login; set `COOKIE_SECURE=true`.
- [ ] Use least-privilege Discord permissions and role hierarchy.
- [ ] Test moderation, ticket transcripts, verification and role assignment with test accounts.
- [ ] Test backup restore in a disposable server and inspect the restore report.
- [ ] Tune anti-nuke thresholds and trusted IDs before enabling automatic punishments.
- [ ] Back up PostgreSQL independently; Discord structural snapshots are not a replacement for database backups.
- [ ] Monitor bot/API logs and ensure the bot stays online for scheduler-driven features.

## 13. Project files to know

| Path | Purpose |
|---|---|
| `bot/index.js` | Discord client, intents, event listeners and background scheduler loops. |
| `bot/commands/definitions.js` | Slash-command registration definitions and descriptions. |
| `bot/commands/handlers.js` | Command dispatch and handler routing. |
| `bot/features/` | Feature services such as moderation, economy, games, tickets, backups and security. |
| `dashboard/api/server.js` | Express API bootstrap, middleware, `/health`, API routes and built dashboard static serving. |
| `dashboard/api/*_routes.js` | Authentication, guild, module, content, operations and dashboard-state endpoints. |
| `dashboard/interface/` | React/Vite dashboard source and dev proxy configuration. |
| `database/pool.js` | Shared PostgreSQL connection pool. |
| `database/migrate.js` | Ordered migration runner. |
| `database/migrations/` | Versioned database schema changes. |
| `.env.example` | Environment variable template; copy it to `.env`. |
| `docker-compose.yml` | PostgreSQL, migration, bot and API services. |

## 14. Verification boundary

This guide documents the current repository configuration and intended startup procedure. A successful local start still depends on valid Discord credentials, a reachable PostgreSQL instance, correct OAuth configuration and current Discord permissions. A `/health` response verifies API liveness only. Complete end-to-end verification must be performed in your own staging Discord server and database before production deployment.

## 10. Deploy on Render with only Build and Start commands

This project can run as **one Render Web Service**. The single start process launches both the Express API (which serves the built React dashboard) and the Discord gateway bot. It also applies database migrations before either service starts.

### Before creating the Render service

1. Push the complete `NEXUS` folder to a private or public Git repository. Do not commit `.env` or real secrets.
2. Create a PostgreSQL database on Render (or use an existing reachable PostgreSQL 15+ database).
3. Copy the database's **Internal Database URL** when the web service and database are in the same Render region. Keep the database private; do not expose it publicly.
4. In the Discord Developer Portal, add this exact OAuth redirect after your Render service name is known:

   `https://YOUR-SERVICE.onrender.com/auth/discord/callback`

### Render service settings

Choose **New → Web Service**, connect the repository, and set the root directory to `NEXUS` only if the repository contains the project inside a parent folder. If the repository root itself contains `package.json`, leave Root Directory blank.

Use these exact two commands:

**Build Command**

```bash
npm install --include=dev && npm run build
```

**Start Command**

```bash
npm start
```

Set the runtime to Node 22 or newer. Do not put `npm run db:migrate`, `npm run deploy:commands`, or separate bot/API commands in Render's Build or Start fields: `npm start` runs migrations and then starts the API and bot together.

### Render environment variables

In the Render service's **Environment** tab, add:

| Key | Value |
|---|---|
| `DISCORD_TOKEN` | Bot token from Discord Developer Portal → Bot |
| `DISCORD_CLIENT_ID` | Discord Application ID |
| `DISCORD_CLIENT_SECRET` | OAuth2 client secret |
| `DISCORD_REDIRECT_URI` | `https://YOUR-SERVICE.onrender.com/auth/discord/callback` |
| `DATABASE_URL` | Render PostgreSQL Internal Database URL |
| `DATABASE_SSL` | `false` when using Render's internal database URL; follow the database provider's TLS instructions for external URLs |
| `SESSION_SECRET` | A unique random value of at least 32 characters |
| `COOKIE_SECURE` | `true` |
| `WEB_ORIGIN` | `https://YOUR-SERVICE.onrender.com` (no trailing slash) |
| `BOT_STATUS` | Optional bot activity text |
| `LOG_LEVEL` | Optional; `info` is a sensible default |
| `TWITCH_CLIENT_ID` | Optional; leave unset if unused |
| `TWITCH_CLIENT_SECRET` | Optional; leave unset if unused |

Render automatically supplies `PORT`. The API now listens on `process.env.PORT` and binds to `0.0.0.0`, so do not hard-code a Render port. `API_PORT` remains only as the local fallback. The public dashboard and API share one origin, so browser requests use relative `/auth`, `/guilds`, `/dashboard-state`, and `/health` paths; no separate Vite service or proxy is needed in production.

### After the first deploy

1. Open `https://YOUR-SERVICE.onrender.com/health`. Expect JSON with `ok: true` and `service: "nexus-api"`.
2. Open `https://YOUR-SERVICE.onrender.com` and test Discord login.
3. Confirm the bot appears online in Discord and is present in the intended test server.
4. Register slash commands once after deployment (or after changing command definitions). Use Render's Shell, if available, from the project root:

   ```bash
   npm run deploy:commands
   ```

   This is a one-time/manual maintenance task, not a third deployment command. It is intentionally not run on every restart because global Discord command registration is not required for each process boot.
5. Check Render logs for `[NEXUS] Database migrations complete`, `[NEXUS] API listening on 0.0.0.0:<port>`, and the Discord client-ready log.

### Important Render hosting notes

- The bot uses a persistent Discord Gateway connection. Use an **always-on paid Web Service/instance** for a continuously online bot. A free instance that sleeps or spins down will take the bot offline until it wakes.
- Keep one running instance unless you have deliberately designed sharding and coordinated migrations. Multiple copies of this combined service would start multiple Discord gateway clients and duplicate scheduled jobs.
- Render's health check path should be `/health`. This is an API liveness check, not proof that Discord is connected or every database query is healthy.
- The database must be reachable when the service starts because migrations run before the bot/API are launched. If migration fails, the start process exits and Render logs show the SQL error; fix the database/configuration and redeploy.
- Do not set `WEB_ORIGIN` to `http://localhost:5173` in production. It must exactly match the HTTPS Render service origin. The OAuth redirect must exactly match the URL registered in Discord.
- Do not add `PORT` as a fixed value in Render. Render injects it. For local use, `API_PORT=3001` is the fallback.

### What the two commands do

- Build: installs runtime and build-time dependencies, then compiles the React/Vite dashboard into `dist/dashboard`.
- Start: checks required environment variables, runs all PostgreSQL migrations, starts the API/dashboard server and Discord bot as child processes, and shuts both down if Render sends a termination signal or either child exits unexpectedly.
