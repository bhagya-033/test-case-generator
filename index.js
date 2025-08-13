const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const OpenAI = require('openai');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

const apiKey = process.env.OPENAI_API_KEY;
if (!apiKey) {
  console.error('Missing OPENAI_API_KEY. Create a backend/.env file with OPENAI_API_KEY=your_key');
}
const openai = apiKey ? new OpenAI({ apiKey }) : null;

function generateTestcasesFromPrompt(problemPrompt) {
  const trimmed = String(problemPrompt || '').trim();
  const base = trimmed ? trimmed.slice(0, 60) : 'the given problem';
  return [
    `1) Minimal/edge input for ${base}`,
    `2) Typical/nominal input for ${base}`,
    `3) Large input for ${base}`,
    `4) Invalid input for ${base}`,
    `5) Randomized input for ${base}`,
  ].join('\n');
}

app.post('/generate-testcase', async (req, res) => {
  const { prompt } = req.body;

  if (!prompt) {
    return res.status(400).json({ error: 'Prompt is required' });
  }

  if (!openai) {
    const local = generateTestcasesFromPrompt(prompt);
    return res.json({ testcases: local, note: 'Using local generator (no OPENAI_API_KEY found).' });
  }

  try {
    const completion = await openai.chat.completions.create({
      messages: [{ role: 'user', content: `Generate test cases for this problem: ${prompt}` }],
      model: 'gpt-4o-mini',
    });

    const responseText = completion.choices[0].message.content.trim();
    res.json({ testcases: responseText });
  } catch (error) {
    console.error('OpenAI error:', error);
    const code = (error && (error.code || error.type)) || '';
    const status = error && error.status;
    const shouldFallback = status === 429 || code === 'insufficient_quota' || code === 'rate_limit_exceeded' || code === 'request_timeout' || code === 'api_connection_error';
    if (shouldFallback) {
      const local = generateTestcasesFromPrompt(prompt);
      return res.json({ testcases: local, note: `Using local generator due to OpenAI error (${code || status}).` });
    }
    res.status(500).json({ error: 'Failed to generate test cases' });
  }
});

app.listen(PORT, () => {
  console.log(`✅ Backend server is running on http://localhost:${PORT}`);
});
