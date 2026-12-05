# NEXUS Dynamic Variable Reference

The shared parser replaces `{variable}` placeholders from a context object. Unknown variables and variables outside a caller's allow-list are removed. A feature must pass only the context it actually owns; a placeholder being registered does not mean every event can resolve it.

| Variable | Context source |
|---|---|
| `{user.mention}` | User mention |
| `{user.username}` | Username |
| `{user.tag}` | Tag/username |
| `{user.id}` | User ID |
| `{user.avatar}` | Avatar URL |
| `{user.nick}` | Member nickname/display name |
| `{server.name}` | Guild name |
| `{server.id}` | Guild ID |
| `{server.memberCount}` | Guild member count |
| `{server.icon}` | Guild icon URL |
| `{channel.name}` | Channel name |
| `{channel.id}` | Channel ID |
| `{channel.mention}` | Channel mention |
| `{bot.name}` | Bot username |
| `{bot.mention}` | Bot mention |
| `{command.name}` | Command name |
| `{message.content}` | Message content |
| `{args}` | Custom command arguments |
| `{moderator.mention}` | Moderator mention |
| `{moderator.tag}` | Moderator tag |
| `{target.mention}` | Moderation target mention |
| `{level}`, `{xp}`, `{rank}` | Leveling context |
| `{wallet}`, `{bank}`, `{currency}` | Economy context |
| `{amount}`, `{reason}`, `{duration}` | Action/economy context |
| `{case.id}`, `{warns.count}` | Moderation context |
| `{ticket.id}`, `{ticket.number}`, `{ticket.opener}` | Ticket context |
| `{prize}`, `{winners}`, `{ends_at}` | Giveaway context |
| `{tag.name}` | Tag context |
| `{event.title}`, `{event.time}` | Calendar/event context |
| `{stars}`, `{message.link}` | Starboard context |
| `{stat.value}`, `{member.count}` | Statistics context |

## Safe use

- Avoid inserting raw untrusted user content into messages that allow mentions.
- Use `allowedMentions` restrictions when sending user-generated or stored template text.
- Register new variables centrally in `bot/global_addons/variable_parser.js` and add tests.
- Pass explicit context per feature; do not expose tokens, environment variables or private database values through placeholders.
