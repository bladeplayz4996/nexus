import { pool } from '../../database/pool.js';
import { getModuleConfig } from './config.js';
const asInt = v => { const n=Number(v); if(!Number.isSafeInteger(n)||n<0) throw new Error('Amount must be a non-negative whole number.'); return n; };
async function economySettings(guildId){const {config={}}=await getModuleConfig(guildId,'economy');return {startingWallet:asInt(config.startingWallet??0),bankCapacity:config.bankCapacity===undefined?null:asInt(config.bankCapacity)};}
async function ensureAccount(db,guildId,userId,startingWallet){await db.query('INSERT INTO economy_accounts(guild_id,user_id,wallet) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[guildId,userId,startingWallet]);}
export async function getAccount(guildId,userId){const settings=await economySettings(guildId);await ensureAccount(pool,guildId,userId,settings.startingWallet);return (await pool.query('SELECT wallet,bank FROM economy_accounts WHERE guild_id=$1 AND user_id=$2',[guildId,userId])).rows[0];}
async function transact(guildId,userId,type,walletDelta,bankDelta,actorId=null,details={},bankCap=null){const settings=await economySettings(guildId);const c=await pool.connect();try{await c.query('BEGIN');await ensureAccount(c,guildId,userId,settings.startingWallet);const {rows}=await c.query('UPDATE economy_accounts SET wallet=wallet+$3,bank=bank+$4,updated_at=now() WHERE guild_id=$1 AND user_id=$2 AND wallet+$3>=0 AND bank+$4>=0 AND ($5::bigint IS NULL OR bank+$4<=$5) RETURNING wallet,bank',[guildId,userId,walletDelta,bankDelta,bankCap]);if(!rows[0])throw new Error(bankCap!==null&&bankDelta>0?'Bank capacity exceeded or insufficient wallet balance.':'Insufficient funds or invalid balance operation.');await c.query('INSERT INTO economy_transactions(guild_id,user_id,actor_id,type,wallet_delta,bank_delta,details) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)',[guildId,userId,actorId,type,walletDelta,bankDelta,JSON.stringify(details)]);await c.query('COMMIT');return rows[0];}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}
export const earn=(g,u,a,t='earn')=>transact(g,u,t,asInt(a),0,null,{});
export async function deposit(g,u,a){const settings=await economySettings(g);return transact(g,u,'deposit',-asInt(a),asInt(a),null,{},settings.bankCapacity);}
export const withdraw=(g,u,a)=>transact(g,u,'withdraw',asInt(a),-asInt(a));
export const transfer=async(g,from,to,a)=>{a=asInt(a);if(from===to)throw new Error('You cannot transfer coins to yourself.');const settings=await economySettings(g);const c=await pool.connect();try{await c.query('BEGIN');await ensureAccount(c,g,from,settings.startingWallet);await ensureAccount(c,g,to,settings.startingWallet);const debit=await c.query('UPDATE economy_accounts SET wallet=wallet-$3 WHERE guild_id=$1 AND user_id=$2 AND wallet >= $3 RETURNING wallet',[g,from,a]);if(!debit.rows[0])throw new Error('Insufficient wallet balance.');const credit=await c.query('UPDATE economy_accounts SET wallet=wallet+$3 WHERE guild_id=$1 AND user_id=$2 RETURNING wallet',[g,to,a]);await c.query("INSERT INTO economy_transactions(guild_id,user_id,type,wallet_delta,details) VALUES($1,$2,'transfer_out',$3,$4::jsonb),($1,$5,'transfer_in',$3,$6::jsonb)",[g,from,-a,JSON.stringify({to}),to,JSON.stringify({from})]);await c.query('COMMIT');return {from:debit.rows[0],to:credit.rows[0]};}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}};
export async function adminAdjust(g,u,a,actor,reason='Admin adjustment'){if(!Number.isSafeInteger(Number(a)))throw new Error('Adjustment must be a whole number.');return transact(g,u,'admin_adjust',Number(a),0,actor,{reason});}
export async function earnWithCooldown(g,u,amount,type,cooldownSeconds){const settings=await economySettings(g);const c=await pool.connect();try{await c.query('BEGIN');const locked=await c.query(`INSERT INTO economy_cooldowns(guild_id,user_id,action,available_at) VALUES($1,$2,$3,now()+($4*interval '1 second')) ON CONFLICT(guild_id,user_id,action) DO UPDATE SET available_at=EXCLUDED.available_at WHERE economy_cooldowns.available_at<=now() RETURNING available_at`,[g,u,type,cooldownSeconds]);if(!locked.rows[0])throw new Error(`You must wait before using ${type} again.`);await ensureAccount(c,g,u,settings.startingWallet);const a=(await c.query('UPDATE economy_accounts SET wallet=wallet+$3,updated_at=now() WHERE guild_id=$1 AND user_id=$2 RETURNING wallet,bank',[g,u,asInt(amount)])).rows[0];await c.query('INSERT INTO economy_transactions(guild_id,user_id,type,wallet_delta) VALUES($1,$2,$3,$4)',[g,u,type,amount]);await c.query('COMMIT');return a;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}
export async function dailyReward(g,u,amount=100){return earnWithCooldown(g,u,amount,'daily',86400);}
export async function economyLeaderboard(g){return (await pool.query('SELECT user_id,wallet+bank AS total FROM economy_accounts WHERE guild_id=$1 ORDER BY total DESC LIMIT 10',[g])).rows;}
export async function listShop(g){return (await pool.query('SELECT * FROM shop_items WHERE guild_id=$1 AND enabled=true ORDER BY price',[g])).rows;}
export async function addShopItem(g,{name,description='',price,stock=null,roleId=null}){const {rows}=await pool.query('INSERT INTO shop_items(guild_id,name,description,price,stock,role_id) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(guild_id,name) DO UPDATE SET description=EXCLUDED.description,price=EXCLUDED.price,stock=EXCLUDED.stock,role_id=EXCLUDED.role_id,enabled=true RETURNING *',[g,name,description,asInt(price),stock,roleId]);return rows[0];}
export async function buyItem(g,u,itemId){const settings=await economySettings(g);const c=await pool.connect();try{await c.query('BEGIN');const item=(await c.query('SELECT * FROM shop_items WHERE guild_id=$1 AND id=$2 AND enabled=true FOR UPDATE',[g,itemId])).rows[0];if(!item)throw new Error('Shop item not found.');if(item.stock===0)throw new Error('This item is out of stock.');await ensureAccount(c,g,u,settings.startingWallet);const account=(await c.query('UPDATE economy_accounts SET wallet=wallet-$3 WHERE guild_id=$1 AND user_id=$2 AND wallet >= $3 RETURNING wallet',[g,u,item.price])).rows[0];if(!account)throw new Error('Not enough coins in your wallet.');if(item.stock!==null)await c.query('UPDATE shop_items SET stock=stock-1 WHERE id=$1',[item.id]);await c.query('INSERT INTO economy_inventory(guild_id,user_id,item_id) VALUES($1,$2,$3) ON CONFLICT(guild_id,user_id,item_id) DO UPDATE SET quantity=economy_inventory.quantity+1',[g,u,item.id]);await c.query("INSERT INTO economy_transactions(guild_id,user_id,type,wallet_delta,details) VALUES($1,$2,'shop_purchase',$3,$4::jsonb)",[g,u,-item.price,JSON.stringify({itemId:item.id,name:item.name})]);await c.query('COMMIT');return item;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}

export async function listInventory(g,u){return (await pool.query('SELECT s.id,s.name,s.description,i.quantity FROM economy_inventory i JOIN shop_items s ON s.id=i.item_id WHERE i.guild_id=$1 AND i.user_id=$2 ORDER BY s.name',[g,u])).rows;}

export async function formatCurrency(guildId,amount){const {config={}}=await getModuleConfig(guildId,'economy');const symbol=String(config.currencySymbol||'🪙');const name=String(config.currencyName||'Nexus Coins');return `${symbol} ${Number(amount).toLocaleString('en-US')} ${name}`;}

const GAME_LIMIT = 1_000_000;
function gameWager(value) {
  const wager = asInt(value);
  if (wager < 1 || wager > GAME_LIMIT) throw new Error(`Wager must be between 1 and ${GAME_LIMIT.toLocaleString('en-US')} coins.`);
  return wager;
}

export async function playWagerGame(guildId, userId, game, wagerValue, resolveGame) {
  const wager = gameWager(wagerValue);
  const settings = await economySettings(guildId);
  const outcome = resolveGame(wager);
  const payout = asInt(outcome.payout || 0);
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await ensureAccount(c, guildId, userId, settings.startingWallet);
    const updated = await c.query(
      'UPDATE economy_accounts SET wallet=wallet-$3+$4,updated_at=now() WHERE guild_id=$1 AND user_id=$2 AND wallet >= $3 RETURNING wallet,bank',
      [guildId, userId, wager, payout]
    );
    if (!updated.rows[0]) throw new Error('Not enough coins in your wallet for that wager.');
    await c.query('INSERT INTO economy_transactions(guild_id,user_id,type,wallet_delta,details) VALUES($1,$2,$3,$4,$5::jsonb)',
      [guildId, userId, `game_${game}`, payout - wager, JSON.stringify({ wager, payout, ...outcome.details })]);
    await c.query('INSERT INTO economy_game_sessions(guild_id,user_id,game,wager,result,payout) VALUES($1,$2,$3,$4,$5::jsonb,$6)',
      [guildId, userId, game, wager, JSON.stringify(outcome.details || {}), payout]);
    await c.query('COMMIT');
    return { ...updated.rows[0], wager, payout, net: payout - wager, ...outcome.details };
  } catch (error) { await c.query('ROLLBACK'); throw error; }
  finally { c.release(); }
}

export async function playSlots(guildId, userId, wager) {
  const symbols = ['🍒', '🍋', '🍇', '🔔', '💎', '7️⃣'];
  return playWagerGame(guildId, userId, 'slots', wager, stake => {
    const reels = Array.from({ length: 3 }, () => symbols[Math.floor(Math.random() * symbols.length)]);
    const counts = reels.reduce((map, symbol) => map.set(symbol, (map.get(symbol) || 0) + 1), new Map());
    const max = Math.max(...counts.values());
    const multiplier = max === 3 ? (reels[0] === '7️⃣' ? 8 : 5) : max === 2 ? 1.5 : 0;
    return { payout: Math.floor(stake * multiplier), details: { reels, multiplier } };
  });
}

export async function playBet(guildId, userId, wager) {
  return playWagerGame(guildId, userId, 'bet', wager, stake => {
    const roll = 1 + Math.floor(Math.random() * 100);
    const won = roll >= 51;
    return { payout: won ? stake * 2 : 0, details: { roll, won, chance: 50 } };
  });
}

async function cooldownTransaction(guildId, userId, action, seconds, operation) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const lock = await c.query(
      `INSERT INTO economy_cooldowns(guild_id,user_id,action,available_at)
       VALUES($1,$2,$3,now()+($4*interval '1 second'))
       ON CONFLICT(guild_id,user_id,action) DO UPDATE SET available_at=EXCLUDED.available_at
       WHERE economy_cooldowns.available_at<=now() RETURNING available_at`,
      [guildId, userId, action, seconds]
    );
    if (!lock.rows[0]) throw new Error(`You must wait before using ${action} again.`);
    const result = await operation(c);
    await c.query('COMMIT');
    return result;
  } catch (error) { await c.query('ROLLBACK'); throw error; }
  finally { c.release(); }
}

export async function playEarningGame(guildId, userId, game) {
  const settings = await economySettings(guildId);
  const rules = {
    crime: { cooldown: 1800, success: 0.48, min: 80, max: 420, penalty: 90, successText: 'You pulled off the heist.', failText: 'The plan went sideways and you paid a fine.' },
    hunt: { cooldown: 900, success: 0.78, min: 25, max: 160, penalty: 0, successText: 'You found a rare virtual collectible.', failText: 'Nothing appeared this time.' },
    fish: { cooldown: 600, success: 0.88, min: 15, max: 120, penalty: 0, successText: 'You caught a virtual fish.', failText: 'The fish got away.' },
    work: { cooldown: 300, success: 1, min: 35, max: 110, penalty: 0, successText: 'Shift complete.', failText: 'No reward.' }
  };
  const rule = rules[game];
  if (!rule) throw new Error('Unknown earning game.');
  const { config = {} } = await getModuleConfig(guildId, 'economy');
  if (game === 'work') { rule.min = asInt(config.workMin ?? rule.min); rule.max = Math.max(rule.min, asInt(config.workMax ?? rule.max)); rule.cooldown = Math.min(86400, Math.max(30, asInt(config.workCooldownSeconds ?? rule.cooldown))); }
  if (game === 'crime') rule.cooldown = Math.min(86400, Math.max(60, asInt(config.crimeCooldownSeconds ?? rule.cooldown)));
  if (game === 'hunt') rule.cooldown = Math.min(86400, Math.max(60, asInt(config.huntCooldownSeconds ?? rule.cooldown)));
  if (game === 'fish') rule.cooldown = Math.min(86400, Math.max(60, asInt(config.fishCooldownSeconds ?? rule.cooldown)));
  return cooldownTransaction(guildId, userId, game, rule.cooldown, async c => {
    await ensureAccount(c, guildId, userId, settings.startingWallet);
    const account = (await c.query('SELECT wallet,bank FROM economy_accounts WHERE guild_id=$1 AND user_id=$2 FOR UPDATE', [guildId, userId])).rows[0];
    const success = Math.random() < rule.success;
    const reward = success ? rule.min + Math.floor(Math.random() * (rule.max - rule.min + 1)) : 0;
    const penalty = !success && rule.penalty ? Math.min(account.wallet, rule.penalty) : 0;
    const delta = reward - penalty;
    const updated = (await c.query('UPDATE economy_accounts SET wallet=wallet+$3,updated_at=now() WHERE guild_id=$1 AND user_id=$2 RETURNING wallet,bank', [guildId, userId, delta])).rows[0];
    await c.query('INSERT INTO economy_transactions(guild_id,user_id,type,wallet_delta,details) VALUES($1,$2,$3,$4,$5::jsonb)', [guildId, userId, game, delta, JSON.stringify({ success, reward, penalty })]);
    await c.query('INSERT INTO economy_game_sessions(guild_id,user_id,game,wager,result,payout) VALUES($1,$2,$3,0,$4::jsonb,$5)', [guildId, userId, game, JSON.stringify({ success, reward, penalty }), reward]);
    return { ...updated, success, reward, penalty, message: success ? rule.successText : rule.failText };
  });
}

export async function robMember(guildId, robberId, targetId) {
  if (robberId === targetId) throw new Error('You cannot rob yourself.');
  const settings = await economySettings(guildId);
  return cooldownTransaction(guildId, robberId, 'rob', 3600, async c => {
    await ensureAccount(c, guildId, robberId, settings.startingWallet);
    await ensureAccount(c, guildId, targetId, settings.startingWallet);
    const ids = [robberId, targetId].sort();
    const locked = await c.query('SELECT user_id,wallet,bank FROM economy_accounts WHERE guild_id=$1 AND user_id=ANY($2::text[]) ORDER BY user_id FOR UPDATE', [guildId, ids]);
    const accounts = new Map(locked.rows.map(row => [row.user_id, row]));
    const target = accounts.get(targetId);
    if (!target || target.wallet < 25) throw new Error('That member does not have enough wallet coins to rob.');
    const success = Math.random() < 0.35;
    const amount = success ? Math.max(1, Math.min(target.wallet, Math.floor(target.wallet * (0.1 + Math.random() * 0.2)))) : Math.min(accounts.get(robberId).wallet, 50);
    if (success) {
      await c.query('UPDATE economy_accounts SET wallet=wallet-$3 WHERE guild_id=$1 AND user_id=$2', [guildId, targetId, amount]);
      await c.query('UPDATE economy_accounts SET wallet=wallet+$3 WHERE guild_id=$1 AND user_id=$2', [guildId, robberId, amount]);
    } else if (amount) {
      await c.query('UPDATE economy_accounts SET wallet=wallet-$3 WHERE guild_id=$1 AND user_id=$2', [guildId, robberId, amount]);
    }
    await c.query('INSERT INTO economy_transactions(guild_id,user_id,type,wallet_delta,details) VALUES($1,$2,$3,$4,$5::jsonb),($1,$6,$7,$8,$9::jsonb)',
      [guildId, robberId, success ? 'rob_success' : 'rob_failed', success ? amount : -amount, JSON.stringify({ targetId }), targetId, success ? 'robbed' : 'rob_attempted', success ? -amount : 0, JSON.stringify({ robberId })]);
    return { success, amount };
  });
}
