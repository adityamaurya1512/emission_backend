import dotenv from 'dotenv';
import { initDB } from './db/init.js';
import { seedDatabase } from './db/seed.js';

dotenv.config();

async function runSeed() {
  try {
    // First initialize the database (creates table if needed)
    console.log('🔧 Initializing database...');
    await initDB();
    
    // Then seed the data
    console.log('🌱 Seeding database...');
    await seedDatabase();
    
    console.log('✅ Database seeding completed successfully');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding database:', error);
    console.error('\n💡 Make sure your DATABASE_URL in .env is correct.');
    console.error('   For Neon DB, it should look like:');
    console.error('   postgresql://user:password@host.neon.tech/dbname?sslmode=require');
    process.exit(1);
  }
}

runSeed();

