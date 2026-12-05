# NEXUS Dashboard API Reference

All dashboard routes require an authenticated Discord session unless explicitly noted. Mutating requests require `X-CSRF-Token` obtained from `GET /auth/csrf`. Guild-scoped routes re-check Manage Server/Administrator and verify that the Nexus bot is installed.

## Authentication

| Method | Route | Purpose |
|---|---|---|
| GET | `/auth/discord` | Begin Discord OAuth2 login |
| GET | `/auth/discord/callback` | OAuth callback and server-side session creation |
| GET | `/auth/me` | Current user identity |
| GET | `/auth/csrf` | CSRF token for this session |
| POST | `/auth/logout` | Destroy session |

## Workspace state

| Method | Route | Purpose |
|---|---|---|
| GET | `/dashboard-state` | Restore last server, section and page |
| PUT | `/dashboard-state` | Save navigation preference |

Workspace state is not an authorization grant. A saved guild is restored only if the current OAuth guild list still permits management and Nexus remains installed.

## Guild configuration

- `GET /guilds` — manageable guild list with Nexus installation state.
- `GET /guilds/:guildId/config` — general configuration.
- `PUT /guilds/:guildId/config` — update allow-listed general settings.
- `GET /guilds/:guildId/modules` — module configuration list.
- `GET /guilds/:guildId/modules/:key` — one module configuration.
- `PUT /guilds/:guildId/modules/:key` — validate and save one module configuration.
- `GET /guilds/:guildId/modules/:key/items` — generic module data list used by selected older workflows.
- `POST /guilds/:guildId/modules/:key/items` — save generic module data.
- `DELETE /guilds/:guildId/modules/:key/items/:id` — remove generic module data.

## Content managers

Base path: `/guilds/:guildId/content`

- Forms: `GET/POST /forms`, `GET /forms/:id/submissions`, `PATCH /forms/:id/submissions/:submissionId`, `DELETE /forms/:id`.
- Calendar: `GET/POST /calendar`, `DELETE /calendar/:id`.
- Tags: `GET/POST /tags`, `DELETE /tags/:id`.
- Templates: `GET/POST /templates`, `DELETE /templates/:id`.

Form question types are `short` and `paragraph`, with a maximum of five questions per Discord modal. Review states are `pending`, `approved`, and `rejected`. Calendar events and reminder preferences are persisted. The bot scheduler sends configured reminders and start-time announcements while the bot is online.

## Read-only server views

- `GET /guilds/:guildId/audit`
- `GET /guilds/:guildId/moderation/cases`
- `GET /guilds/:guildId/levels/leaderboard`
- `GET /guilds/:guildId/economy/leaderboard`
- `GET /guilds/:guildId/economy/transactions`

Use pagination or bounded limits for any future list endpoints. Do not trust guild IDs, role IDs, channel IDs, or configuration payloads supplied by the browser.

## Operations Studio

Base path: `/guilds/:guildId/operations`

- `GET /backups` — list server structural backups.
- `POST /backups` — queue backup creation for the bot worker.
- `POST /backups/:backupId/restore` — queue a supported structural restore.
- `GET /jobs` — inspect queued/completed/failed bot actions.
- `GET /security` — list security incidents.
- `GET /tickets` — list ticket activity.
- `GET/POST /shop`, `DELETE /shop/:itemId` — shop item management.
- `GET/POST /announcements`, `DELETE /announcements/:announcementId` — scheduled announcement management.

Backup actions are executed by the bot process from `bot_action_queue`. The bot must be online for queued jobs, scheduled announcements and calendar reminders to run.
