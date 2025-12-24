import pkg from 'pg';
const { Pool } = pkg;

let pool;

export function getDB() {
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
    });
    
    pool.on('connect', () => {
      console.log('✅ Connected to PostgreSQL (Neon) database');
    });
    
    pool.on('error', (err) => {
      console.error('Unexpected error on idle client', err);
    });
  }
  return pool;
}

export async function initDB() {
  const db = getDB();
  
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS emissions (
        id SERIAL PRIMARY KEY,
        industry TEXT NOT NULL,
        sector TEXT NOT NULL,
        year INTEGER NOT NULL,
        value REAL NOT NULL,
        unit TEXT DEFAULT 'MtCO2e',
        country TEXT DEFAULT 'Global',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(industry, sector, year)
      )
    `);
    console.log('✅ Emissions table ready');
    
    // Check if data exists and seed if needed
    const result = await db.query('SELECT COUNT(*) as count FROM emissions');
    const count = parseInt(result.rows[0].count);
    
    if (count === 0) {
      console.log('📊 Seeding database with sample emissions data...');
      const seedModule = await import('./seed.js');
      await seedModule.seedDatabase();
    } else {
      console.log(`✅ Database already has ${count} records`);
    }
  } catch (error) {
    console.error('Error initializing database:', error);
  }
}

// Promisified database methods (already async with pg)
export const dbQuery = async (sql, params = []) => {
  const db = getDB();
  return await db.query(sql, params);
};

export const dbRun = async (sql, params = []) => {
  return await dbQuery(sql, params);
};

export const dbGet = async (sql, params = []) => {
  const result = await dbQuery(sql, params);
  return result.rows[0] || null;
};

export const dbAll = async (sql, params = []) => {
  const result = await dbQuery(sql, params);
  return result.rows;
};
