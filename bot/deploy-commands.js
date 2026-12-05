import 'dotenv/config';
import { REST, Routes } from 'discord.js';
import { commands } from './commands/definitions.js';
if(!process.env.DISCORD_TOKEN||!process.env.DISCORD_CLIENT_ID)throw new Error('DISCORD_TOKEN and DISCORD_CLIENT_ID are required');
const rest=new REST({version:'10'}).setToken(process.env.DISCORD_TOKEN);
await rest.put(Routes.applicationCommands(process.env.DISCORD_CLIENT_ID),{body:commands});
console.log(`Registered ${commands.length} Nexus slash commands globally.`);
