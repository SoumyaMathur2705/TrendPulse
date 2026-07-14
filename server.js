require('dotenv').config();
const express = require('express');
const path = require('path');
const { Agent, fetch: undiciFetch } = require('undici');

const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.ANTHROPIC_API_KEY;
const LLM_API_BASE = process.env.LLM_API_BASE || 'https://api.anthropic.com/v1/messages';
const USE_CHAT_COMPLETIONS = LLM_API_BASE.includes('/chat/completions');
const CHAT_MODEL = process.env.LLM_MODEL || 'openai/gpt-5.5';
const ALLOW_INSECURE_TLS = process.env.LLM_ALLOW_INSECURE_TLS === 'true';
const insecureAgent = ALLOW_INSECURE_TLS
  ? new Agent({ connect: { rejectUnauthorized: false } })
  : undefined;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const SYSTEM_PROMPT = `You are a senior e-commerce merchandising analyst who advises marketplace sellers on what to build next for a given product category or SSCAT (seller sub-category). You produce sharp, specific, non-generic guidance grounded in real seasonal and fashion/product trends, written for an Indian online marketplace seller audience unless the category clearly suggests another market.

Respond with ONLY a single valid JSON object, no markdown fences, no preamble, no commentary. Keep every string concise. Match this exact schema:

{
  "category": "string, the category name as given or cleaned up",
  "overview": "one or two punchy sentences summarizing the core trend direction, in the voice of a trend report",
  "emerging_trends": [
    {"title": "3-6 word trend name", "description": "one short sentence, max 18 words"}
  ],
  "product_types": ["short product type phrase", "..."],
  "product_visuals": [
    {"product_type": "must exactly match one string from product_types", "svg": "a single-line flat vector icon as a valid SVG string"}
  ],
  "attributes": ["short attribute sellers should add", "..."],
  "seller_pitch": "a 2-3 sentence first-person style pitch a seller could use to describe why they're launching this product, written to sound persuasive and specific, not generic",
  "priority_gaps": ["short phrase describing a whitespace or under-served gap, ordered by priority, most important first", "..."],
  "keywords": ["short seo keyword or title phrase a seller could use in a listing title", "..."],
  "creative_direction": {
    "color_palette": [{"name":"color name", "hex":"#RRGGBB"}],
    "imagery_notes": "one short sentence on photography/creative direction",
    "styling_notes": "one short sentence on styling or presentation direction"
  },
  "use_cases": ["short phrase describing who/when this product gets used", "..."]
}

Provide exactly: 4 emerging_trends, 6 product_types, 6 product_visuals (one per product_type, same order), 7 attributes, 4 priority_gaps, 9 keywords, 4 color_palette entries with real distinct hex values matching the described palette, 5 use_cases. Be specific to the category given, never generic filler.

Rules for each "svg" value in product_visuals:
- Must be a single-line string (no newlines) starting with "<svg" and ending with "</svg>".
- Use viewBox="0 0 64 64" and only simple flat shapes: <path>, <rect>, <circle>, <ellipse>, <polygon>, <polyline>, <line>, <g>. No <text>, no <script>, no external references (no href/xlink:href/image tags), no filters, no gradients.
- Use ONLY single quotes for every attribute value inside the SVG (e.g. viewBox='0 0 64 64'), never double quotes, so it embeds safely inside a JSON string.
- Color the icon using hex values from this brief's own creative_direction.color_palette so it visually matches the trend.
- Keep it a simple, recognizable flat icon silhouette of that specific product type (not a generic box or placeholder), under 500 characters.`;

app.post('/api/trend-brief', async (req, res) => {
  if (!API_KEY) {
    return res.status(500).json({
      error: 'Server is missing ANTHROPIC_API_KEY. Add it to your .env file and restart the server.'
    });
  }

  const category = (req.body && req.body.category || '').trim();
  if (!category) {
    return res.status(400).json({ error: 'category is required' });
  }

  try {
    const headers = { 'Content-Type': 'application/json' };
    let body;

    if (USE_CHAT_COMPLETIONS) {
      headers['Authorization'] = `Bearer ${API_KEY}`;
      body = {
        model: CHAT_MODEL,
        max_tokens: 4000,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: `Category or SSCAT: ${category}` }
        ]
      };
    } else {
      headers['x-api-key'] = API_KEY;
      headers['anthropic-version'] = '2023-06-01';
      body = {
        model: 'claude-sonnet-5',
        max_tokens: 4000,
        system: SYSTEM_PROMPT,
        messages: [
          { role: 'user', content: `Category or SSCAT: ${category}` }
        ]
      };
    }

    const doFetch = insecureAgent ? undiciFetch : fetch;
    const response = await doFetch(LLM_API_BASE, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      ...(insecureAgent ? { dispatcher: insecureAgent } : {})
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error('LLM API error:', response.status, errText);
      return res.status(502).json({ error: 'Upstream API error. Check your API key and try again.' });
    }

    const data = await response.json();
    let raw;
    let truncated = false;
    if (USE_CHAT_COMPLETIONS) {
      raw = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content || '').trim();
      truncated = data.choices && data.choices[0] && data.choices[0].finish_reason === 'length';
    } else {
      const textBlocks = (data.content || [])
        .filter((b) => b.type === 'text')
        .map((b) => b.text);
      raw = textBlocks.join('\n').trim();
      truncated = data.stop_reason === 'max_tokens';
    }
    raw = raw.replace(/^```json/i, '').replace(/^```/, '').replace(/```$/, '').trim();

    let brief;
    try {
      brief = JSON.parse(raw);
    } catch (parseErr) {
      const match = raw.match(/\{[\s\S]*\}/);
      if (match) {
        try {
          brief = JSON.parse(match[0]);
        } catch (secondErr) {
          console.error('JSON parse failed even after regex extraction.', { truncated, rawLength: raw.length, rawTail: raw.slice(-200) });
          throw secondErr;
        }
      } else {
        console.error('JSON parse failed, no closing brace found (likely truncated).', { truncated, rawLength: raw.length, rawTail: raw.slice(-200) });
        throw parseErr;
      }
    }

    res.json(brief);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: 'Could not generate the brief (the response may have been cut off). Please try again.'
    });
  }
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`TrendPulse running at http://localhost:${PORT}`);
    if (!API_KEY) {
      console.warn('Warning: ANTHROPIC_API_KEY is not set. Copy .env.example to .env and add your key.');
    }
  });
}

module.exports = app;
