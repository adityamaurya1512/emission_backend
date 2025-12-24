import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import { chatWithDB } from './routes/chat.js';
import { webSearch } from './routes/webSearch.js';
import { initDB } from './db/init.js';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// Initialize database
initDB().catch(console.error);

// Routes
app.post('/api/chat', chatWithDB);
app.post('/api/web-search', webSearch);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Emission Dashboard API is running' });
});

app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});

