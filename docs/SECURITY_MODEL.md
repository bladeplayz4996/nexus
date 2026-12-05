# NEXUS Security Model

## Trust boundaries

1. Discord Gateway events and interactions are untrusted input.
2. Dashboard browser state is untrusted; authorization is enforced in Express.
3. PostgreSQL is the persistent source of truth; client input is never used as a SQL identifier.
4. External provider responses are untrusted and must be validated before Discord display.

## Dashboard controls

- OAuth2 state validation and server-side PostgreSQL sessions.
- HTTP-only SameSite cookies; enable Secure cookies behind HTTPS.
- CSRF token required for mutating API requests.
- Helmet headers and API rate limits.
- Every guild-scoped operation rechecks the current user's Manage Server/Administrator access and bot installation.
- Dashboard restore state is only a preference, never an authorization grant.
- Backup and restore actions are queued for the bot process; the dashboard API does not store the bot token.

## Bot controls

- Moderation and role changes use Discord permission and role hierarchy checks.
- Economy mutations use SQL transactions and non-negative balance constraints.
- Verification answers are hashed with a challenge-specific salt, expire and have attempt limits.
- Ticket close/reopen is restricted to the opener or configured support staff/Manage Channels.
- Anti-nuke counters are persisted per guild, actor and audit action; monitored events are logged and can trigger log, timeout, quarantine, kick or ban responses.
- Quarantine removes roles the bot can manage (preserving @everyone, managed roles and roles above the bot), then adds the configured quarantine role. Roles above the bot remain and can retain dangerous permissions.
- Scheduled announcement payloads are bounded and mentions are disabled by default in the dashboard editor.

## Anti-nuke coverage and limitations

The monitor currently watches channel create/delete/update and overwrite changes; role create/delete/update; member ban/kick/role updates; webhook create/update/delete; bot additions; guild updates; integration create/update/delete; emoji and sticker create/update/delete; and member prune where the installed Discord.js API exposes those audit event constants. It ignores the server owner and configured trusted user IDs or trusted role IDs. Configure `actionLimit`, `windowSeconds`, `response`, `timeoutMinutes`, `quarantineRoleId`, `trustedUserIds` and `logChannelId` in the dashboard.

This is defense-in-depth, not guaranteed prevention. Audit-log delivery can be delayed or unavailable, Discord permissions/role hierarchy constrain responses, and no bot can stop every owner/admin or platform-level action. Use a staging server to tune thresholds. Keep the server owner and trusted IDs correct, and do not set an aggressive ban policy without careful testing.

## Backup and restore limitations

Snapshots include supported guild settings, non-managed roles, supported channel types and permission overwrites, emojis, stickers and the ban list when the bot has Ban Members permission. Restore creates new resources and remaps supported role/channel overwrites. It does not restore messages, thread history, original IDs, webhooks, integrations, invites, onboarding state, scheduled events, third-party application state or managed roles. Restores are additive and do not delete current resources. Review the restore report.

## Production hardening

- Use HTTPS and a trusted reverse proxy.
- Rotate secrets if exposed and keep `.env` out of source control.
- Keep dependencies patched and review advisories.
- Restrict PostgreSQL network access and maintain encrypted off-host backups.
- Add monitoring, log rotation and restore drills.
- Validate bot permissions, intents, OAuth, backup/restore and every enabled module in a private staging guild before production.
