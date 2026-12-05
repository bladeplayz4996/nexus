# NEXUS PostgreSQL Data Model

PostgreSQL is the authoritative database. JSONB stores flexible module payloads; relational tables store balances, ownership, event history and indexed state.

## Migration policy

`npm run db:migrate` creates initial tables and applies numbered SQL files in order, recording successful migrations in `schema_migrations`. Each migration runs in a transaction. Production migrations are additive; never edit an already-applied migration.

## Core tables

- `guild_configs`, `module_configs` — server-wide and module-specific settings.
- `dashboard_user_state`, `dashboard_saved_views` — last selected page/server and saved views.
- `dashboard_audit`, `audit_events`, `security_incidents`, `security_actor_windows` — configuration audit, Discord audit and anti-nuke counters.
- `moderation_cases`, `warnings`, `moderation_exemptions`, `guild_reports` — moderation records and report/exemption foundation.
- `xp_profiles` — per-server member XP.
- `economy_accounts`, `economy_transactions`, `economy_cooldowns`, `economy_inventory`, `shop_items`, `economy_game_sessions` — virtual wager/earning history; `discord_game_sessions` — persistent interactive board/trivia/word-game state.

## Workflow tables

- `tickets` — opener, channel, claim, status, transcript, close/reopen timestamps.
- `giveaways`, `giveaway_entries` — giveaway lifecycle and entrants.
- `verification_challenges` — hashed challenge answers, attempts, expiry and consumption state.
- `server_backups`, `backup_restore_runs` — structural snapshots/checksum and restore reports.
- `bot_action_queue` — dashboard-requested bot actions such as backup creation and restore.
- `guild_calendar_events`, `calendar_event_reminders`, `scheduled_announcements` — persisted event/reminder and message scheduling.
- `guild_forms`, `form_submissions`, `message_templates`, `tags`, `custom_commands`, `module_data` — content and automation definitions.
- `temp_roles`, `persistent_member_roles`, `reaction_roles`, `reaction_role_panels`, `reaction_role_options` — role workflows.
- `starboard_entries`, `birthdays`, `birthday_runs`, `afk_profiles` — engagement state.
- `feed_subscriptions`, `auto_responders`, `sticky_messages`, `voice_text_links` — integration and automation state.

## Operational rules

- Discord IDs are text, never JavaScript numbers.
- Economy mutations run in transactions and create ledger records.
- Dashboard guild access is validated by the API for every guild-scoped request.
- Backup restore is additive and creates new Discord IDs; it is not a full server clone.
- Scheduled tasks require the bot process to be online. The bot queue uses PostgreSQL so the dashboard API never receives the bot token.
- Keep database backups encrypted and off-host. Structural Discord snapshots are separate from PostgreSQL backups.
