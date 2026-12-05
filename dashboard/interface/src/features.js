const features = {
  "sections": [
    {
      "id": "general",
      "name": "General",
      "icon": "Settings",
      "items": [
        "Main",
        "Settings",
        "Custom Profile",
        "Role Connections"
      ]
    },
    {
      "id": "messaging",
      "name": "Messaging",
      "icon": "MessageSquare",
      "items": [
        "Announcements",
        "Message Builder",
        "Templates",
        "Actions",
        "Auto Responders",
        "Auto Threads",
        "Sticky Messages",
        "Ticketing",
        "Giveaways",
        "Forms",
        "Server Calendar",
        "Tags"
      ]
    },
    {
      "id": "commands",
      "name": "Commands",
      "icon": "Terminal",
      "items": [
        "Custom Commands",
        "Slash Commands"
      ]
    },
    {
      "id": "engagement",
      "name": "Server Engagement",
      "icon": "TrendingUp",
      "items": [
        "Levels",
        "Server Leaderboard",
        "Stats",
        "Temporary Voice",
        "Statistics Channels",
        "Starboard",
        "Birthdays",
        "Voice Text Linking"
      ]
    },
    {
      "id": "roles",
      "name": "Roles",
      "icon": "Users",
      "items": [
        "Auto Roles",
        "Reaction Roles",
        "Temporary Roles",
        "Persistent Roles",
        "Tag Role",
        "Factions"
      ]
    },
    {
      "id": "moderation",
      "name": "Moderation",
      "icon": "Shield",
      "items": [
        "Auto Nicks",
        "Anti-Nuke & Quarantine",
        "Smart Backups & Restore",
        "Anti-Raid & Lockdowns",
        "Verification System",
        "Heat Automod & Filters",
        "Permits, Rescue Key & Appeals",
        "Honeypot",
        "Moderation",
        "Warnings",
        "Moderation Cases",
        "Logs",
        "Auto Delete & Auto Purge",
        "Slowmode"
      ]
    },
    {
      "id": "social",
      "name": "Social Feeds",
      "icon": "Radio",
      "items": [
        "YouTube",
        "Twitch"
      ]
    },
    {
      "id": "utilities",
      "name": "Utilities",
      "icon": "Wrench",
      "items": [
        "LoveCalc",
        "Fun & Media",
        "Audit Logs"
      ]
    },
    {
      "id": "economy",
      "name": "Economy Engine",
      "icon": "Coins",
      "items": [
        "Master Settings & Currency",
        "Earning, Risk & Cooldowns",
        "Shop & Role Picker Builder",
        "Member Economy & Logs"
      ]
    }
  ],
  "implementation": {
    "implemented": [
      "Core slash commands",
      "Moderation cases and warnings",
      "XP and leaderboard",
      "OAuth2 dashboard",
      "Guild configuration persistence",
      "Embed builder",
      "Permission checks"
    ],
    "planned": [
      "Tickets",
      "Giveaways",
      "Forms",
      "Anti-nuke",
      "Backups and restore",
      "Verification",
      "Advanced automod",
      "Economy shop and games",
      "Social feed integrations",
      "Temporary voice",
      "Reaction roles"
    ]
  }
};
export default features;
