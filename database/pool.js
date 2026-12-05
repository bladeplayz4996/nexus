import pg from 'pg';
const { Pool } = pg;
export const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : false, max: 15, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 });
pool.on('error', error => console.error('[NEXUS][DB] idle client error', error));
