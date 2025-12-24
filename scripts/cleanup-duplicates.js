import dotenv from 'dotenv';
import { getDB } from '../db/init.js';

dotenv.config();

async function cleanupDuplicates() {
  const db = getDB();
  
  try {
    console.log('🔍 Finding duplicate records...');
    
    // Find duplicates based on industry, sector, and year
    const duplicates = await db.query(`
      SELECT industry, sector, year, COUNT(*) as count
      FROM emissions
      GROUP BY industry, sector, year
      HAVING COUNT(*) > 1
    `);
    
    if (duplicates.rows.length === 0) {
      console.log('✅ No duplicates found!');
      return;
    }
    
    console.log(`Found ${duplicates.rows.length} duplicate groups:`);
    duplicates.rows.forEach(row => {
      console.log(`  - ${row.industry} / ${row.sector} / ${row.year}: ${row.count} records`);
    });
    
    // Delete duplicates, keeping only the first one (lowest ID)
    console.log('\n🧹 Cleaning up duplicates (keeping oldest record)...');
    
    const result = await db.query(`
      DELETE FROM emissions
      WHERE id NOT IN (
        SELECT MIN(id)
        FROM emissions
        GROUP BY industry, sector, year
      )
    `);
    
    console.log(`✅ Removed ${result.rowCount} duplicate records`);
    console.log('✅ Database cleanup complete!');
    
  } catch (error) {
    console.error('❌ Error cleaning up duplicates:', error);
  } finally {
    process.exit(0);
  }
}

cleanupDuplicates();

