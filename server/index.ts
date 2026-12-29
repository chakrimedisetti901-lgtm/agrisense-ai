import { createApp } from './app.js';
import { config } from './config.js';

const app = createApp();

app.listen(config.port, () => {
  console.log(`AgriSense AI API listening on http://localhost:${config.port}`);
  console.log(
    `AI Provider: ${config.geminiApiKey ? 'Gemini' : config.openaiApiKey ? 'OpenAI' : 'Deterministic agronomic fallback (set GEMINI_API_KEY or OPENAI_API_KEY to enable live LLM)'}`
  );
});
