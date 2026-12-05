const buckets = new Map();
export function checkCooldown(key, durationMs) { const now=Date.now(), until=buckets.get(key)||0; if(until>now) return {allowed:false,remainingMs:until-now}; buckets.set(key,now+durationMs); return {allowed:true,remainingMs:0}; }
export function clearCooldown(key){buckets.delete(key)}
