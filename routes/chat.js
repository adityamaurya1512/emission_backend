import OpenAI from 'openai';
import { getDB, dbAll, dbQuery } from '../db/init.js';

function getOpenAI() {
  return new OpenAI({
    apiKey: process.env.OPENAI_API_KEY
  });
}

// Function to get database schema and sample data
async function getSchemaInfo() {
  const db = getDB();
  
  try {
    // Get table schema
    const schemaResult = await dbQuery(`
      SELECT 
        column_name, 
        data_type, 
        is_nullable,
        column_default
      FROM information_schema.columns 
      WHERE table_name = 'emissions'
      ORDER BY ordinal_position
    `);
    
    // Get sample data
    const sampleResult = await dbQuery(`
      SELECT * FROM emissions LIMIT 3
    `);
    
    // Get distinct values for categorical columns
    const industries = await dbQuery(`
      SELECT DISTINCT industry FROM emissions ORDER BY industry
    `);
    const sectors = await dbQuery(`
      SELECT DISTINCT sector FROM emissions ORDER BY sector LIMIT 10
    `);
    const years = await dbQuery(`
      SELECT DISTINCT year FROM emissions ORDER BY year
    `);
    
    return {
      schema: schemaResult.rows,
      sample: sampleResult.rows,
      industries: industries.rows.map(r => r.industry),
      sectors: sectors.rows.map(r => r.sector),
      years: years.rows.map(r => r.year)
    };
  } catch (error) {
    console.error('Error fetching schema:', error);
    // Return fallback schema
    return {
      schema: [
        { column_name: 'id', data_type: 'integer', is_nullable: 'NO' },
        { column_name: 'industry', data_type: 'text', is_nullable: 'NO' },
        { column_name: 'sector', data_type: 'text', is_nullable: 'NO' },
        { column_name: 'year', data_type: 'integer', is_nullable: 'NO' },
        { column_name: 'value', data_type: 'real', is_nullable: 'NO' },
        { column_name: 'unit', data_type: 'text', is_nullable: 'YES' },
        { column_name: 'country', data_type: 'text', is_nullable: 'YES' }
      ],
      sample: [],
      industries: ['Energy', 'Industrial', 'Agriculture', 'Buildings', 'Waste'],
      sectors: [],
      years: [2020, 2021, 2022]
    };
  }
}

// Generate system prompt with actual schema
async function getSQLSystemPrompt() {
  const schemaInfo = await getSchemaInfo();
  
  const schemaDesc = schemaInfo.schema.map(col => {
    let desc = `- ${col.column_name} (${col.data_type})`;
    if (col.column_default) desc += ` - default: ${col.column_default}`;
    if (col.is_nullable === 'YES') desc += ' - nullable';
    return desc;
  }).join('\n');
  
  const sampleData = schemaInfo.sample.length > 0 
    ? `\n\nSample data:\n${JSON.stringify(schemaInfo.sample, null, 2)}`
    : '';
  
  const availableValues = `
Available values:
- Industries: ${schemaInfo.industries.join(', ')}
- Sectors: ${schemaInfo.sectors.length > 0 ? schemaInfo.sectors.join(', ') : 'Various (see sample data)'}
- Years: ${schemaInfo.years.join(', ')}`;
  
  return `You are a SQL query generator for a PostgreSQL emissions database.

DATABASE SCHEMA:
Table: emissions
${schemaDesc}${sampleData}${availableValues}

RULES:
1. Generate ONLY a valid PostgreSQL SQL query
2. Do not include explanations, markdown, backticks, or any other text - ONLY the SQL query
3. Use exact column names and data types as shown in schema
4. For text comparisons, use single quotes: WHERE industry = 'Energy'
5. If the question cannot be answered with SQL, return: "CANNOT_ANSWER"

EXAMPLES:
User: "What are total emissions by industry?"
SQL: SELECT industry, SUM(value) as total FROM emissions GROUP BY industry

User: "Show me emissions for Energy sector in 2022"
SQL: SELECT * FROM emissions WHERE industry = 'Energy' AND year = 2022

User: "Which sector has the highest emissions?"
SQL: SELECT sector, SUM(value) as total FROM emissions GROUP BY sector ORDER BY total DESC LIMIT 1

User: "Compare emissions across years"
SQL: SELECT year, SUM(value) as total FROM emissions GROUP BY year ORDER BY year`;
}

const RESPONSE_SYSTEM_PROMPT = `You are a helpful assistant that explains emissions data. 
Given SQL query results, provide a clear, concise answer to the user's question.

CRITICAL RULES - FOLLOW STRICTLY:
1. Format your response as 3-4 concise bullet points (use • or - for bullets)
2. Each bullet point should highlight a key insight from the data
3. Keep bullet points brief (1-2 sentences each)
4. Format numbers nicely (e.g., 13,500 MtCO2e)
5. NEVER mention charts, graphs, visualizations, or asking if user wants to see data visualized
6. NEVER add questions like "Would you like to see..." or "To visualize..." or "Creating a chart..."
7. ONLY provide the bullet points with data insights - nothing else
8. End your response after the last bullet point - no additional text

Example format:
• First key insight from the data
• Second important finding or comparison
• Third relevant observation
• Fourth point if applicable`;

// Transform SQL results to chart-friendly format
function transformForChart(data) {
  if (!data || !Array.isArray(data) || data.length === 0) {
    return null;
  }

  const firstRow = data[0];
  const keys = Object.keys(firstRow).filter(k => 
    k !== 'id' && k !== 'created_at' && k !== 'unit' && k !== 'country'
  );

  // Case 1: Time series data (has 'year' key)
  if (keys.includes('year')) {
    return data.map(row => ({
      year: row.year,
      value: row.total || row.sum || row.value || 0,
      ...(row.industry && { industry: row.industry }),
      ...(row.sector && { sector: row.sector })
    }));
  }

  // Case 2: Aggregated data (has 'total' or 'sum')
  if (keys.includes('total') || keys.includes('sum')) {
    return data.map(row => ({
      name: row.industry || row.sector || row.category || 'Total',
      value: row.total || row.sum || row.value || 0
    }));
  }

  // Case 3: Raw data with value
  if (keys.includes('value')) {
    const categoryKey = keys.find(k => 
      k !== 'value' && 
      ['industry', 'sector', 'category', 'name'].includes(k)
    ) || keys.find(k => k !== 'value');
    
    return data.map(row => ({
      name: row[categoryKey] || 'Unknown',
      value: row.value || 0
    }));
  }

  // Case 4: Default - use first non-numeric key as name, first numeric as value
  const nameKey = keys.find(k => typeof firstRow[k] === 'string');
  const valueKey = keys.find(k => typeof firstRow[k] === 'number');
  
  if (nameKey && valueKey) {
    return data.map(row => ({
      name: row[nameKey] || 'Unknown',
      value: row[valueKey] || 0
    }));
  }

  // Fallback: return as-is
  return data;
}

export async function chatWithDB(req, res) {
  try {
    const { message, chatHistory = [] } = req.body;

    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }

    // Step 1: Get dynamic schema information
    const sqlSystemPrompt = await getSQLSystemPrompt();

    // Step 2: Generate SQL query from user message
    const messagesForSQL = [
      { role: 'system', content: sqlSystemPrompt },
      ...chatHistory.map(msg => ({
        role: msg.role === 'user' ? 'user' : 'assistant',
        content: msg.role === 'user' ? msg.content : `Previous query result: ${JSON.stringify(msg.data || {})}`
      })),
      { role: 'user', content: message }
    ];

    const sqlCompletion = await getOpenAI().chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages: messagesForSQL,
      temperature: 0.1,
      max_tokens: 200
    });

    let sqlQuery = sqlCompletion.choices[0].message.content.trim();
    
    // Clean up SQL query (remove markdown code blocks if present)
    sqlQuery = sqlQuery.replace(/```sql\n?/g, '').replace(/```\n?/g, '').trim();

    // Check if query cannot be answered
    if (sqlQuery.includes('CANNOT_ANSWER') || !sqlQuery.toUpperCase().startsWith('SELECT')) {
      return res.json({
        message: "I can help you query emissions data. Try asking about industries, sectors, years, or emission values.",
        data: null,
        chartData: null,
        sqlQuery: null
      });
    }

    // Step 2: Execute SQL query
    let queryResults;
    try {
      queryResults = await dbAll(sqlQuery);
    } catch (sqlError) {
      console.error('SQL Error:', sqlError);
      return res.json({
        message: "I had trouble understanding your question. Could you rephrase it? For example: 'Show emissions by industry' or 'What are the emissions for Energy sector in 2022?'",
        data: null,
        chartData: null,
        sqlQuery: null,
        error: sqlError.message
      });
    }

    // Step 3: Generate natural language response
    const responseMessages = [
      { role: 'system', content: RESPONSE_SYSTEM_PROMPT },
      { role: 'user', content: `Question: ${message}\n\nData: ${JSON.stringify(queryResults)}\n\nProvide a concise answer with 3-4 bullet points summarizing key insights from the data. Format exactly as specified in the system prompt.` }
    ];

    const responseCompletion = await getOpenAI().chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages: responseMessages,
      temperature: 0.7,
      max_tokens: 350
    });

    const responseText = responseCompletion.choices[0].message.content.trim();

    // Transform data for chart visualization
    const chartData = transformForChart(queryResults);

    res.json({
      message: responseText,
      data: queryResults,  // Raw data for table view
      chartData: chartData, // Normalized data for charts
      sqlQuery: sqlQuery,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Chat error:', error);
    res.status(500).json({ 
      error: 'Failed to process chat message',
      details: error.message 
    });
  }
}

