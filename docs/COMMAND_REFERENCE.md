# NEXUS Slash Command Reference — v1.3.0

Every slash-command description begins with one matching emoji. Some commands require their module enabled. Discord permissions and role hierarchy are checked at runtime.

| Command | Description |
|---|---|
| `/ping` | 🏓 Check Nexus latency. |
| `/help` | 📚 View Nexus commands and capabilities. |
| `/serverinfo` | 🏠 View server information. |
| `/userinfo` | 👤 View a member profile. |
| `/ban`, `/kick`, `/timeout`, `/softban`, `/unban` | 🔨 Moderation actions. |
| `/warn`, `/warnings`, `/case` | ⚠️ Warning and case management. |
| `/purge`, `/slowmode` | 🧹 Channel moderation. |
| `/rank`, `/leaderboard`, `/addxp`, `/removexp`, `/setlevel` | 🏆 XP and leveling. |
| `/balance`, `/daily`, `/work` | 💰 Wallet, daily reward and work. |
| `/deposit`, `/withdraw`, `/pay`, `/richest` | 🏦 Banking, transfers and leaderboard. |
| `/crime`, `/hunt`, `/fish`, `/rob` | 🦹 Virtual-currency risk and earning activities. |
| `/slots`, `/bet` | 🎰 Virtual wager games. |
| `/shop`, `/buy`, `/inventory`, `/addshopitem`, `/addcoins`, `/removecoins` | 🛍️ Shop and economy administration. |
| `/ticketpanel` | 🎫 Post a ticket panel; ticket claim/close/reopen are buttons. |
| `/giveaway` | 🎉 Start a timed giveaway. |
| `/backup`, `/backup-list`, `/backup-restore` | 🧰 Create, list and restore structural server backups. Restore requires explicit confirmation. |
| `/temp-role`, `/birthday`, `/reactionrole` | 🎭 Role and birthday tools. |
| `/feedadd` | 📡 Subscribe to a creator feed. |
| `/verificationpanel` | 🛂 Post the arithmetic CAPTCHA-style verification panel. |
| `/customcommand`, `/deletecustomcommand`, `/addtag`, `/tag` | 🧩 Custom commands and tags. |
| `/apply` | 📝 Open a server application form. |
| `/joke`, `/meme`, `/cat`, `/dog` | 😂 Clean fun and media. |
| `/8ball`, `/coinflip`, `/roll`, `/choose`, `/love`, `/td` | 🎲 Random and social fun commands. |
| `/rps`, `/tictactoe`, `/connect4`, `/trivia`, `/wordguess`, `/guess` | 🎮 Interactive mini-games and word guessing. |

## Deploy changes

Run `npm run deploy:commands` after changing definitions. Global Discord command updates may take time to appear in clients.
