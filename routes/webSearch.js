import OpenAI from 'openai';
import axios from 'axios';
import * as cheerio from 'cheerio';

function getOpenAI() {
  return new OpenAI({
    apiKey: process.env.OPENAI_API_KEY
  });
}

const WEB_SEARCH_SYSTEM_PROMPT = `You are a helpful assistant that provides information about emissions, climate change, and environmental data.

IMPORTANT FORMATTING REQUIREMENTS:
1. Format your response as 3-4 concise bullet points (use • or - for bullets)
2. Each bullet point should be a key insight or fact
3. Keep bullet points brief (1-2 sentences each)
4. At the end, include 1-2 relevant source links in the format: "Sources: [Title](link)"
5. Focus on emissions-related insights, trends, and relevant data

Example format:
• First key point about the topic
• Second important insight or fact
• Third relevant information
• Fourth point if applicable

Sources: [Source Title](source-link) | [Another Source](another-link)`;

// Simple web search using DuckDuckGo HTML (no API key needed)
async function searchWeb(query) {
  try {
    const searchUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query + ' emissions')}`;
    const response = await axios.get(searchUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
    
    const $ = cheerio.load(response.data);
    const results = [];
    
    $('.result').slice(0, 5).each((i, elem) => {
      const title = $(elem).find('.result__title a').text().trim();
      const link = $(elem).find('.result__title a').attr('href');
      const snippet = $(elem).find('.result__snippet').text().trim();
      
      if (title && snippet) {
        results.push({ title, link, snippet });
      }
    });
    
    return results;
  } catch (error) {
    console.error('Web search error:', error);
    // Fallback: return empty results
    return [];
  }
}

export async function webSearch(req, res) {
  try {
    const { message, chatHistory = [] } = req.body;

    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }

    // Step 1: Perform web search
    const searchResults = await searchWeb(message);

    if (searchResults.length === 0) {
      return res.json({
        message: "I couldn't find relevant information. Please try rephrasing your question or check your internet connection.",
        sources: [],
        timestamp: new Date().toISOString()
      });
    }

    // Step 2: Format search results for LLM
    const searchContext = searchResults.map((result, idx) => 
      `[Source ${idx + 1}]: ${result.title}\n${result.snippet}\n${result.link}`
    ).join('\n\n');

    // Step 3: Generate response using LLM with search context
    const messages = [
      { role: 'system', content: WEB_SEARCH_SYSTEM_PROMPT },
      ...chatHistory.map(msg => ({
        role: msg.role === 'user' ? 'user' : 'assistant',
        content: msg.content
      })),
      { 
        role: 'user', 
        content: `Question: ${message}\n\nSearch Results:\n${searchContext}\n\nProvide a concise answer with 3-4 bullet points summarizing key information, followed by 1-2 source links. Format exactly as specified in the system prompt.` 
      }
    ];

    const completion = await getOpenAI().chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages: messages,
      temperature: 0.7,
      max_tokens: 400
    });

    let responseText = completion.choices[0].message.content.trim();
    
    // Extract source links from response if present, otherwise use top 2 search results
    const sourceLinks = [];
    const linkRegex = /\[([^\]]+)\]\(([^)]+)\)/g;
    let match;
    while ((match = linkRegex.exec(responseText)) !== null && sourceLinks.length < 2) {
      sourceLinks.push({ title: match[1], link: match[2] });
    }
    
    // If no links found in response, use top 2 search results
    const finalSources = sourceLinks.length > 0 
      ? sourceLinks 
      : searchResults.slice(0, 2).map(r => ({ title: r.title, link: r.link }));

    res.json({
      message: responseText,
      sources: finalSources,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Web search error:', error);
    res.status(500).json({ 
      error: 'Failed to perform web search',
      details: error.message 
    });
  }
}

