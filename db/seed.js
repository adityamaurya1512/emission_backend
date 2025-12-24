import { getDB, dbRun, dbQuery } from './init.js';

const emissionsData = [
  // Energy Sector
  { industry: 'Energy', sector: 'Electricity Generation', year: 2020, value: 13500, country: 'Global' },
  { industry: 'Energy', sector: 'Electricity Generation', year: 2021, value: 13800, country: 'Global' },
  { industry: 'Energy', sector: 'Electricity Generation', year: 2022, value: 14000, country: 'Global' },
  { industry: 'Energy', sector: 'Transportation', year: 2020, value: 8200, country: 'Global' },
  { industry: 'Energy', sector: 'Transportation', year: 2021, value: 8500, country: 'Global' },
  { industry: 'Energy', sector: 'Transportation', year: 2022, value: 8800, country: 'Global' },
  { industry: 'Energy', sector: 'Manufacturing', year: 2020, value: 6200, country: 'Global' },
  { industry: 'Energy', sector: 'Manufacturing', year: 2021, value: 6400, country: 'Global' },
  { industry: 'Energy', sector: 'Manufacturing', year: 2022, value: 6600, country: 'Global' },
  
  // Industrial Sector
  { industry: 'Industrial', sector: 'Cement Production', year: 2020, value: 2800, country: 'Global' },
  { industry: 'Industrial', sector: 'Cement Production', year: 2021, value: 2900, country: 'Global' },
  { industry: 'Industrial', sector: 'Cement Production', year: 2022, value: 3000, country: 'Global' },
  { industry: 'Industrial', sector: 'Steel Production', year: 2020, value: 3200, country: 'Global' },
  { industry: 'Industrial', sector: 'Steel Production', year: 2021, value: 3300, country: 'Global' },
  { industry: 'Industrial', sector: 'Steel Production', year: 2022, value: 3400, country: 'Global' },
  { industry: 'Industrial', sector: 'Chemicals', year: 2020, value: 1800, country: 'Global' },
  { industry: 'Industrial', sector: 'Chemicals', year: 2021, value: 1850, country: 'Global' },
  { industry: 'Industrial', sector: 'Chemicals', year: 2022, value: 1900, country: 'Global' },
  
  // Agriculture Sector
  { industry: 'Agriculture', sector: 'Livestock', year: 2020, value: 7100, country: 'Global' },
  { industry: 'Agriculture', sector: 'Livestock', year: 2021, value: 7200, country: 'Global' },
  { industry: 'Agriculture', sector: 'Livestock', year: 2022, value: 7300, country: 'Global' },
  { industry: 'Agriculture', sector: 'Rice Cultivation', year: 2020, value: 1200, country: 'Global' },
  { industry: 'Agriculture', sector: 'Rice Cultivation', year: 2021, value: 1250, country: 'Global' },
  { industry: 'Agriculture', sector: 'Rice Cultivation', year: 2022, value: 1300, country: 'Global' },
  { industry: 'Agriculture', sector: 'Fertilizers', year: 2020, value: 800, country: 'Global' },
  { industry: 'Agriculture', sector: 'Fertilizers', year: 2021, value: 820, country: 'Global' },
  { industry: 'Agriculture', sector: 'Fertilizers', year: 2022, value: 850, country: 'Global' },
  
  // Buildings Sector
  { industry: 'Buildings', sector: 'Residential', year: 2020, value: 2800, country: 'Global' },
  { industry: 'Buildings', sector: 'Residential', year: 2021, value: 2900, country: 'Global' },
  { industry: 'Buildings', sector: 'Residential', year: 2022, value: 3000, country: 'Global' },
  { industry: 'Buildings', sector: 'Commercial', year: 2020, value: 1900, country: 'Global' },
  { industry: 'Buildings', sector: 'Commercial', year: 2021, value: 1950, country: 'Global' },
  { industry: 'Buildings', sector: 'Commercial', year: 2022, value: 2000, country: 'Global' },
  
  // Waste Sector
  { industry: 'Waste', sector: 'Landfills', year: 2020, value: 1600, country: 'Global' },
  { industry: 'Waste', sector: 'Landfills', year: 2021, value: 1650, country: 'Global' },
  { industry: 'Waste', sector: 'Landfills', year: 2022, value: 1700, country: 'Global' },
  { industry: 'Waste', sector: 'Wastewater', year: 2020, value: 500, country: 'Global' },
  { industry: 'Waste', sector: 'Wastewater', year: 2021, value: 520, country: 'Global' },
  { industry: 'Waste', sector: 'Wastewater', year: 2022, value: 540, country: 'Global' },
];

export async function seedDatabase() {
  const db = getDB();
  
  // Check if data already exists to avoid duplicates
  const existingCount = await dbQuery('SELECT COUNT(*) as count FROM emissions');
  const count = parseInt(existingCount.rows[0].count);
  
  if (count > 0) {
    console.log(`⚠️  Database already has ${count} records. Skipping seed to avoid duplicates.`);
    return;
  }
  
  let inserted = 0;
  for (const record of emissionsData) {
    // Check if this exact record already exists
    const exists = await dbQuery(
      `SELECT COUNT(*) as count FROM emissions 
       WHERE industry = $1 AND sector = $2 AND year = $3`,
      [record.industry, record.sector, record.year]
    );
    
    if (parseInt(exists.rows[0].count) === 0) {
      await dbRun(
        `INSERT INTO emissions (industry, sector, year, value, unit, country) 
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [record.industry, record.sector, record.year, record.value, 'MtCO2e', record.country]
      );
      inserted++;
    }
  }
  
  console.log(`✅ Seeded ${inserted} new emissions records (${count} already existed)`);
}
