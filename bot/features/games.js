import { randomUUID } from 'node:crypto';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from 'discord.js';
import { pool } from '../../database/pool.js';

const makeId = () => randomUUID().replaceAll('-', '').slice(0, 10);
const token = ['❌', '⭕'];
const tttWins = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
const rps = ['rock','paper','scissors'];
const rpsEmoji = { rock: '🪨', paper: '📄', scissors: '✂️' };
const wordBank = ['galaxy','discord','nexus','nebula','dragon','phoenix','keyboard','rainbow','starlight','adventure'];
const triviaBank = [
  { question: 'Which planet is known as the Red Planet?', options: ['Venus','Mars','Jupiter','Mercury'], answer: 1, note: 'Mars appears red because of iron oxide on its surface.' },
  { question: 'How many sides does a hexagon have?', options: ['5','6','7','8'], answer: 1, note: 'A hexagon has six sides.' },
  { question: 'Which ocean is the largest?', options: ['Atlantic','Indian','Pacific','Arctic'], answer: 2, note: 'The Pacific Ocean is the largest.' },
  { question: 'What is the chemical symbol for gold?', options: ['Ag','Au','Gd','Go'], answer: 1, note: 'Gold uses the symbol Au.' },
  { question: 'Which animal is the largest mammal?', options: ['African elephant','Blue whale','Giraffe','Orca'], answer: 1, note: 'The blue whale is the largest known animal.' }
];

async function createSession(interaction, game, opponentId, state, ttlMinutes = 10) {
  const id = makeId();
  await pool.query('INSERT INTO discord_game_sessions(id,guild_id,game,owner_id,opponent_id,channel_id,state,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,now()+($8 * interval \'1 minute\'))',
    [id, interaction.guildId, game, interaction.user.id, opponentId, interaction.channelId, JSON.stringify(state), ttlMinutes]);
  return id;
}

function tttComponents(id, board, finished = false) {
  return [0,1,2].map(row => new ActionRowBuilder().addComponents(...[0,1,2].map(col => {
    const index = row * 3 + col;
    return new ButtonBuilder().setCustomId(`nexus:game:ttt:${id}:${index}`).setLabel(board[index] === null ? '·' : board[index]).setStyle(board[index] === 'X' ? ButtonStyle.Primary : board[index] === 'O' ? ButtonStyle.Success : ButtonStyle.Secondary).setDisabled(finished || board[index] !== null);
  })));
}
function tttEmbed(state, status = 'active') {
  const turn = state.players[state.current];
  const desc = status === 'won' ? `🏆 <@${state.winner}> wins!` : status === 'draw' ? '🤝 The game ended in a draw.' : `Turn: <@${turn}> (${token[state.current]})`;
  return new EmbedBuilder().setColor(0x8b5cf6).setTitle('⭕ NEXUS TIC-TAC-TOE').setDescription(`${state.players.map((p,i)=>`${token[i]} <@${p}>`).join('\n')}\n\n${desc}`).setFooter({ text: 'NEXUS • Mini Games' });
}

export async function startTicTacToe(interaction, opponent) {
  if (opponent.bot || opponent.id === interaction.user.id) return interaction.reply({ content: 'Choose another human member to play Tic-Tac-Toe.', ephemeral: true });
  const state = { players: [interaction.user.id, opponent.id], board: Array(9).fill(null), current: 0, winner: null };
  const id = await createSession(interaction, 'tictactoe', opponent.id, state);
  const message = await interaction.channel.send({ content: `${opponent}`, embeds: [tttEmbed(state)], components: tttComponents(id, state.board) });
  await pool.query('UPDATE discord_game_sessions SET message_id=$2 WHERE id=$1', [id, message.id]);
  return interaction.reply({ content: `⭕ Tic-Tac-Toe started against ${opponent}.`, ephemeral: true });
}

function connectComponents(id, board, finished = false) {
  return [new ActionRowBuilder().addComponents(...Array.from({ length: 7 }, (_, col) => new ButtonBuilder().setCustomId(`nexus:game:connect4:${id}:${col}`).setLabel(String(col + 1)).setStyle(ButtonStyle.Primary).setDisabled(finished || board[0][col] !== null)))];
}
function connectEmbed(state, status = 'active') {
  const board = state.board.map(row => row.map(cell => cell === 0 ? '🔴' : cell === 1 ? '🟡' : '⚫').join('')).join('\n');
  const desc = status === 'won' ? `🏆 <@${state.winner}> wins!` : status === 'draw' ? '🤝 The game ended in a draw.' : `Turn: <@${state.players[state.current]}> (${state.current === 0 ? '🔴' : '🟡'})`;
  return new EmbedBuilder().setColor(0x8b5cf6).setTitle('🔴 NEXUS CONNECT FOUR').setDescription(`${board}\n\n${state.players.map((p,i)=>`${i===0?'🔴':'🟡'} <@${p}>`).join('\n')}\n\n${desc}`).setFooter({ text: 'Choose a column to drop your disc' });
}
function connectWinner(board, row, col, player) {
  const directions = [[0,1],[1,0],[1,1],[1,-1]];
  for (const [dr,dc] of directions) {
    let count = 1;
    for (const sign of [-1,1]) { let r=row+dr*sign,c=col+dc*sign; while(r>=0&&r<6&&c>=0&&c<7&&board[r][c]===player){count++;r+=dr*sign;c+=dc*sign;} }
    if (count >= 4) return true;
  }
  return false;
}
export async function startConnectFour(interaction, opponent) {
  if (opponent.bot || opponent.id === interaction.user.id) return interaction.reply({ content: 'Choose another human member to play Connect Four.', ephemeral: true });
  const state = { players: [interaction.user.id, opponent.id], board: Array.from({ length: 6 }, () => Array(7).fill(null)), current: 0, winner: null };
  const id = await createSession(interaction, 'connect4', opponent.id, state);
  const message = await interaction.channel.send({ content: `${opponent}`, embeds: [connectEmbed(state)], components: connectComponents(id, state.board) });
  await pool.query('UPDATE discord_game_sessions SET message_id=$2 WHERE id=$1', [id, message.id]);
  return interaction.reply({ content: `🔴 Connect Four started against ${opponent}.`, ephemeral: true });
}

export async function startRps(interaction) {
  const state = { choice: null };
  const id = await createSession(interaction, 'rps', null, state);
  const row = new ActionRowBuilder().addComponents(...rps.map(choice => new ButtonBuilder().setCustomId(`nexus:game:rps:${id}:${choice}`).setLabel(choice[0].toUpperCase()+choice.slice(1)).setEmoji(rpsEmoji[choice]).setStyle(ButtonStyle.Primary)));
  const message = await interaction.reply({ embeds: [new EmbedBuilder().setColor(0x8b5cf6).setTitle('✊ NEXUS ROCK PAPER SCISSORS').setDescription('Choose your move against Nexus.').setFooter({ text: 'NEXUS • Mini Games' })], components: [row], fetchReply: true });
  await pool.query('UPDATE discord_game_sessions SET message_id=$2 WHERE id=$1', [id, message.id]);
}

export async function startTrivia(interaction) {
  const question = triviaBank[Math.floor(Math.random() * triviaBank.length)];
  const id = await createSession(interaction, 'trivia', null, question);
  const row = new ActionRowBuilder().addComponents(...question.options.map((option,index)=>new ButtonBuilder().setCustomId(`nexus:game:trivia:${id}:${index}`).setLabel(option).setStyle(ButtonStyle.Primary)));
  const message = await interaction.reply({ embeds: [new EmbedBuilder().setColor(0x8b5cf6).setTitle('🧠 NEXUS TRIVIA').setDescription(question.question).setFooter({ text: 'Choose an answer • 10 minute expiry' })], components: [row], fetchReply: true });
  await pool.query('UPDATE discord_game_sessions SET message_id=$2 WHERE id=$1', [id, message.id]);
}

export async function startWordGuess(interaction) {
  const word = wordBank[Math.floor(Math.random() * wordBank.length)];
  const state = { word, guessed: [], attempts: 7 };
  const { rows: active } = await pool.query("SELECT id FROM discord_game_sessions WHERE guild_id=$1 AND owner_id=$2 AND game='wordguess' AND status='active' AND expires_at>now()", [interaction.guildId, interaction.user.id]);
  if (active.length) return interaction.reply({ content: 'You already have an active Word Guess game. Use `/guess` with a letter to continue.', ephemeral: true });
  const id = await createSession(interaction, 'wordguess', null, state, 15);
  await interaction.reply({ content: `🔤 **NEXUS WORD GUESS**\nWord: ${word.replace(/./g, '＿ ')}\nAttempts: **7**\nUse \`/guess letter:<letter>\` to guess one letter. Game #${id}.`, ephemeral: true });
}

export async function guessWord(interaction, letter) {
  const value = String(letter || '').toLowerCase();
  if (!/^[a-z]$/.test(value)) return interaction.reply({ content: 'Enter exactly one English letter.', ephemeral: true });
  const { rows } = await pool.query("SELECT * FROM discord_game_sessions WHERE guild_id=$1 AND owner_id=$2 AND game='wordguess' AND status='active' AND expires_at>now() ORDER BY created_at DESC LIMIT 1", [interaction.guildId, interaction.user.id]);
  const session = rows[0];
  if (!session) return interaction.reply({ content: 'You do not have an active Word Guess game. Start one with `/wordguess`.', ephemeral: true });
  const state = session.state;
  if (state.guessed.includes(value)) return interaction.reply({ content: 'You already guessed that letter.', ephemeral: true });
  state.guessed.push(value);
  if (!state.word.includes(value)) state.attempts -= 1;
  const won = [...state.word].every(ch => state.guessed.includes(ch));
  const lost = state.attempts <= 0;
  const status = won ? 'won' : lost ? 'lost' : 'active';
  await pool.query('UPDATE discord_game_sessions SET state=$2::jsonb,status=$3,updated_at=now() WHERE id=$1', [session.id, JSON.stringify(state), status]);
  const display = [...state.word].map(ch => state.guessed.includes(ch) ? ch.toUpperCase() : '＿').join(' ');
  return interaction.reply({ content: `${won ? '🎉 **You solved it!**' : lost ? `💀 **Out of attempts. The word was ${state.word.toUpperCase()}.**` : '🔤 **Word Guess**'}\n${display}\nAttempts remaining: **${state.attempts}**`, ephemeral: true });
}

export async function handleGameButton(interaction) {
  const [, , game, id, action] = interaction.customId.split(':');
  const c = await pool.connect();
  let session, state, status, resultText = '';
  try {
    await c.query('BEGIN');
    const found = await c.query('SELECT * FROM discord_game_sessions WHERE id=$1 AND guild_id=$2 FOR UPDATE', [id, interaction.guildId]);
    session = found.rows[0];
    if (!session || session.status !== 'active' || new Date(session.expires_at) <= new Date()) { await c.query('ROLLBACK'); return interaction.reply({ content: 'This game has ended or expired.', ephemeral: true }); }
    if (game === 'rps' || game === 'trivia') {
      if (interaction.user.id !== session.owner_id) { await c.query('ROLLBACK'); return interaction.reply({ content: 'Only the member who started this game can answer.', ephemeral: true }); }
      state = session.state;
      if (game === 'rps') {
        if (!rps.includes(action)) { await c.query('ROLLBACK'); return interaction.reply({ content: 'Invalid move.', ephemeral: true }); }
        const bot = rps[Math.floor(Math.random()*3)];
        const outcome = action === bot ? 'draw' : ((action==='rock'&&bot==='scissors')||(action==='paper'&&bot==='rock')||(action==='scissors'&&bot==='paper')) ? 'won' : 'lost';
        status = outcome;
        resultText = `You: ${rpsEmoji[action]} **${action}**\nNexus: ${rpsEmoji[bot]} **${bot}**\n${outcome==='won'?'🏆 You win!':outcome==='draw'?'🤝 It is a draw.':'Nexus wins this round.'}`;
      } else {
        const answer = Number(action);
        if (!Number.isInteger(answer) || answer < 0 || answer > 3) { await c.query('ROLLBACK'); return interaction.reply({ content: 'Invalid trivia answer.', ephemeral: true }); }
        status = answer === state.answer ? 'won' : 'lost';
        resultText = `${state.options.map((option,index)=>`${index===state.answer?'✅':'•'} ${option}`).join('\n')}\n\n${status==='won'?'🎉 Correct answer!':'❌ Not quite.'} ${state.note}`;
      }
    } else if (game === 'ttt' || game === 'connect4') {
      state = session.state;
      if (!state.players.includes(interaction.user.id)) { await c.query('ROLLBACK'); return interaction.reply({ content: 'You are not a player in this game.', ephemeral: true }); }
      if (state.players[state.current] !== interaction.user.id) { await c.query('ROLLBACK'); return interaction.reply({ content: 'It is not your turn.', ephemeral: true }); }
      if (game === 'ttt') {
        const cell = Number(action);
        if (!Number.isInteger(cell) || cell < 0 || cell > 8 || state.board[cell] !== null) { await c.query('ROLLBACK'); return interaction.reply({ content: 'That square is not available.', ephemeral: true }); }
        state.board[cell] = state.current === 0 ? 'X' : 'O';
        const win = tttWins.some(line => line.every(index => state.board[index] === state.board[cell]));
        if (win) { status = 'won'; state.winner = interaction.user.id; }
        else if (state.board.every(Boolean)) status = 'draw';
        else { state.current = 1 - state.current; status = 'active'; }
      } else {
        const col = Number(action);
        if (!Number.isInteger(col) || col < 0 || col > 6 || state.board[0][col] !== null) { await c.query('ROLLBACK'); return interaction.reply({ content: 'That column is full or invalid.', ephemeral: true }); }
        let row = -1;
        for (let r=5;r>=0;r--) if (state.board[r][col] === null) { row=r; break; }
        if (row < 0) { await c.query('ROLLBACK'); return interaction.reply({ content: 'That column is full.', ephemeral: true }); }
        const player = state.current;
        state.board[row][col] = player;
        if (connectWinner(state.board,row,col,player)) { status='won'; state.winner=interaction.user.id; }
        else if (state.board.every(line=>line.every(cell=>cell !== null))) status='draw';
        else { state.current=1-state.current; status='active'; }
      }
    } else { await c.query('ROLLBACK'); return interaction.reply({ content: 'Unknown game type.', ephemeral: true }); }
    await c.query('UPDATE discord_game_sessions SET state=$2::jsonb,status=$3,updated_at=now() WHERE id=$1', [id, JSON.stringify(state), status]);
    await c.query('COMMIT');
  } catch (error) { await c.query('ROLLBACK').catch(()=>{}); throw error; }
  finally { c.release(); }

  if (game === 'rps') {
    const row = new ActionRowBuilder().addComponents(...rps.map(choice=>new ButtonBuilder().setCustomId(`nexus:game:rps:${id}:${choice}`).setLabel(choice).setEmoji(rpsEmoji[choice]).setStyle(ButtonStyle.Secondary).setDisabled(true)));
    return interaction.update({ embeds: [new EmbedBuilder().setColor(0x8b5cf6).setTitle('✊ NEXUS ROCK PAPER SCISSORS').setDescription(resultText)], components: [row] });
  }
  if (game === 'trivia') {
    const row = new ActionRowBuilder().addComponents(...state.options.map((option,index)=>new ButtonBuilder().setCustomId(`nexus:game:trivia:${id}:${index}`).setLabel(option).setStyle(index===state.answer?ButtonStyle.Success:ButtonStyle.Secondary).setDisabled(true)));
    return interaction.update({ embeds: [new EmbedBuilder().setColor(0x8b5cf6).setTitle('🧠 NEXUS TRIVIA').setDescription(`${state.question}\n\n${resultText}`)], components: [row] });
  }
  const finished = status !== 'active';
  if (game === 'ttt') return interaction.update({ embeds: [tttEmbed(state, status)], components: tttComponents(id, state.board, finished) });
  return interaction.update({ embeds: [connectEmbed(state, status)], components: connectComponents(id, state.board, finished) });
}

export async function expireGameSessions() {
  await pool.query("UPDATE discord_game_sessions SET status='expired',updated_at=now() WHERE status='active' AND expires_at<=now()");
}

export function truthOrDare() {
  const truths = ['What is one skill you wish you had?', 'What is the funniest thing that happened to you recently?', 'What is your most-used emoji?', 'Which fictional world would you visit?'];
  const dares = ['Send a message using only emojis.', 'Describe your day as a movie title.', 'Give someone in the server a genuine compliment.', 'Write a tiny poem about a potato.'];
  const dare = Math.random() < 0.5;
  const items = dare ? dares : truths;
  return { type: dare ? 'Dare' : 'Truth', prompt: items[Math.floor(Math.random()*items.length)] };
}
