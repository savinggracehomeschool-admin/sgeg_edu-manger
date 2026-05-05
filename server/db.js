import pg from 'pg';
const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  console.error('FATAL: DATABASE_URL is not set. Create a server/.env file or set it in Render.');
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes('render.com') ? { rejectUnauthorized: false } : false,
  max: 10,
});

pool.on('error', (err) => {
  console.error('Unexpected DB pool error:', err.message);
});

// Verify connection on startup
pool.query('SELECT 1').catch((err) => {
  console.error('FATAL: Cannot connect to database:', err.message);
  process.exit(1);
});

export default pool;
