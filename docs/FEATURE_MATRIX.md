# NEXUS Feature Matrix — v1.3.0

A visible dashboard page or a saved config is not proof that every related feature is complete. This matrix describes the current source implementation and its known limits.

Legend: **Working/basic** = core workflow is implemented; **Partial** = useful operational paths exist but advanced requirements remain; **Foundation** = only configuration/schema/helper exists; **Planned** = no operational workflow.

## Core and dashboard

| Area | Status | Notes |
|---|---|---|
| Discord.js v14 bot and slash registration | Working/basic | Deploy commands with `npm run deploy:commands`; privileged intents must be enabled in Developer Portal. |
| Permissions and role hierarchy | Working/basic | Discord permissions remain authoritative. |
| Variable parser and embed builder | Partial | Reusable variables, validation and templates; member/role/channel mention autocomplete is not implemented. |
| OAuth2 and server discovery | Working/basic | Server-side Manage Server/Administrator and bot-installation checks. |
| Persistent dashboard location | Working/basic | Restores server, section, page and sidebar preference if the user still has access. |
| Per-guild module settings | Working/basic | PostgreSQL JSONB and allow-listed module keys. |
| Dashboard operations editors | Working/basic | Backups/jobs, security incidents, ticket activity, shop CRUD and scheduled announcements have dedicated pages. |
| Dedicated content editors | Working/basic | Forms, calendar events/reminders, tags and templates. Some advanced editor functions remain. |

## Messaging and engagement

| Feature | Status | Notes |
|---|---|---|
| Welcome/leave/boost | Working/basic | Configured channels, variable replacement and optional DM. |
| Auto responders and sticky messages | Partial | Basic matching/repost; advanced conditions and recovery remain. |
| Auto threads | Working/basic | One configured trigger channel and Discord archive duration. |
| Tickets | Working/basic | Private create, support roles, claim, close, transcript (up to 1,000 fetched messages) in PostgreSQL, optional TXT transcript channel delivery and reopen. No multi-step ticket forms or full panel builder yet. |
| Giveaways | Partial | Persistent entries and timed winner selection; role restrictions, rerolls and complete management UI remain. |
| Forms | Working/basic | Up to five Discord modal questions, submissions and dashboard approve/reject; conditional logic and reviewer-role authorization remain. |
| Calendar | Working/basic | Event CRUD plus scheduled reminder and start-time announcement worker; bot must be online. |
| Scheduled announcements | Working/basic | PostgreSQL queue with send time, channel and plain/JSON payload; bot must be online. |
| Tags | Working/basic | Dashboard CRUD and optional single allowed role for `/tag`. |
| Leveling | Partial | XP/rank/leaderboard; reward roles, analytics and rank-card customization remain. |
| Starboard and birthdays | Working/basic | Core workflows; birthday scheduler uses UTC and lacks timezone-aware user profiles. |
| Temporary voice and voice-text | Partial | Core create/cleanup/link; advanced concurrency and recovery remain. |

## Moderation and security

| Feature | Status | Notes |
|---|---|---|
| Moderation | Working/basic | Ban, kick, softban, timeout, unban, warnings, cases, purge and slowmode. |
| Automod | Partial | Invite/link, mention, caps and rate checks; full heat scoring, phishing intelligence and malicious URL inspection remain. |
| Anti-raid | Partial | Rolling join threshold and optional timeout/one-channel lockdown; no complete risk model or panic-mode suite. |
| Anti-nuke | Partial | Persistent per-actor/per-event action windows, incident history, alerts and configurable log/timeout/quarantine/kick/ban response for monitored audit actions. Cannot guarantee prevention and does not cover every possible Discord event. |
| CAPTCHA verification | Working/basic | In-Discord arithmetic challenge, hashed answer, expiry and attempt limit. Not image CAPTCHA, web verification or identity proof. |
| Honeypot | Partial | Trap channel and configured action; safe setup and bot permissions required. |
| Backups and restore | Partial | Structural snapshot and additive restore for supported server settings, roles, channels, overwrites, emojis, stickers and ban-list snapshots when permissions allow. IDs are regenerated; messages, webhooks, integrations and other non-structural data are not restored. Scheduled retention is supported. |
| Rescue keys, appeals, panic modes | Planned | Not operational. |

## Economy and games

| Feature | Status | Notes |
|---|---|---|
| Wallet/bank/transactions | Working/basic | PostgreSQL transactions and non-negative balance constraints. |
| Daily/work | Working/basic | Persistent cooldowns; configurable work payouts. |
| Crime/hunt/fish/rob | Working/basic | Virtual-currency risk/earning flows with persistent cooldowns and ledger records. |
| Slots and 50/50 bet | Working/basic | Virtual wagers and payouts are transactional; no real money or cash-out. |
| Shop/inventory | Partial | Item CRUD, purchase, stock and optional role reward; consumable item activation and full role-picker UI remain. |
| Tic-tac-toe, Connect Four, RPS, wordguess, trivia | Working/basic | Interactive Discord buttons, turn validation and persisted session state; sessions expire after 10–15 minutes. |

## External requirements and known limits

- PostgreSQL must be running and migrations applied.
- Discord token, OAuth credentials, exact redirect URL and strong session secret are required.
- The bot requires module-specific permissions and intents; anti-nuke needs View Audit Log.
- Twitch feeds require optional app credentials; social provider uptime is external.
- Live Discord, OAuth, production frontend build and database restore drills have not been run in this workspace.
