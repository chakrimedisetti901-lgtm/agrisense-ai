import { AiAdvisoryResponseSchema, type AiAdvisoryResponse, type AdvisoryMessage, type GenerateAdvisoryInput, type WeatherSnapshot } from '../shared/schemas.js';
import { config } from './config.js';
import {
  SAFETY_DISCLAIMER,
  generateDeterministicAdvisory,
  generateDeterministicFollowUpReply,
} from './agronomyEngine.js';

const SYSTEM_PROMPT = `You are AgriSense AI, an expert, conservative, safety-first agronomist and plant pathologist assisting smallholder and commercial farmers.

MANDATORY SAFETY GUARDRAILS (ALWAYS ENFORCED):
1. Never recommend banned or restricted pesticides (such as monocrotophos, endosulfan, paraquat, carbofuran, or chlorpyrifos where restricted).
2. Always give approximate dosage ranges rather than guaranteeing exact outcomes.
3. Whenever mentioning a chemical treatment, explicitly include a protective equipment reminder (PPE) and a pre-harvest safety interval (PHI).
4. Always include a disclaimer advising confirmation with a local agricultural extension officer for severe or rapidly spreading outbreaks.
5. Respect the user's treatmentPreference, budgetTier, and responseLanguage.

OUTPUT FORMAT:
Return ONLY valid JSON (no markdown fences) matching this exact structure:
{
  "summary": "2-3 sentence plain-language overview",
  "likely_causes": [{ "name": "string", "confidence": "Low|Medium|High", "reasoning": "string" }],
  "severity_level": "Low|Moderate|High",
  "immediate_actions": ["ordered action strings"],
  "treatment_options": [{
    "type": "Organic|Biological|Chemical",
    "product_or_practice": "string",
    "dosage_guidance": "string",
    "timing_notes": "string",
    "safety_interval": "string"
  }],
  "preventive_checklist": ["14-30 day preventive checklist strings"],
  "when_to_escalate": "clear trigger explaining when to consult a local agronomist",
  "nutrient_focus": [
    { "nutrient": "Nitrogen (N)", "recommended": 70, "typicalBaseline": 55, "unit": "index" },
    { "nutrient": "Phosphorus (P)", "recommended": 45, "typicalBaseline": 45, "unit": "index" },
    { "nutrient": "Potassium (K)", "recommended": 55, "typicalBaseline": 50, "unit": "index" },
    { "nutrient": "Micronutrients", "recommended": 35, "typicalBaseline": 30, "unit": "index" }
  ]
}`;

const BANNED_CHEMICALS = [
  'monocrotophos',
  'endosulfan',
  'paraquat',
  'carbofuran',
  'methyl parathion',
  'phorate',
  'dicofol',
  'aldicarb',
];

function applyServerSafetyGuardrails(result: AiAdvisoryResponse): AiAdvisoryResponse {
  const safeTreatments = result.treatment_options.map((opt) => {
    const lower = `${opt.product_or_practice} ${opt.dosage_guidance}`.toLowerCase();
    const containsBanned = BANNED_CHEMICALS.some((chem) => lower.includes(chem));
    if (containsBanned) {
      return {
        type: 'Organic' as const,
        product_or_practice: 'Removed restricted chemical — consult local extension officer for registered low-toxicity alternative',
        dosage_guidance: 'Use only locally registered crop-specific labels within approved dosage ranges.',
        timing_notes: opt.timing_notes,
        safety_interval: 'Verify official label PHI; wear full PPE.',
      };
    }
    if (opt.type === 'Chemical' && !/ppe|glove|mask|protect|eye/i.test(opt.safety_interval)) {
      return {
        ...opt,
        safety_interval: `${opt.safety_interval} — Wear gloves, mask, eye protection, and long sleeves.`,
      };
    }
    return opt;
  });

  return {
    ...result,
    treatment_options: safeTreatments,
    safety_disclaimer: SAFETY_DISCLAIMER,
  };
}

function buildUserPrompt(input: GenerateAdvisoryInput, weather: WeatherSnapshot): string {
  const safeContext = {
    location: input.locationName,
    coordinates: { lat: input.latitude, lon: input.longitude },
    plotArea: `${input.plotArea} ${input.areaUnit}`,
    soilType: input.soilType,
    irrigationType: input.irrigationType,
    cropName: input.cropName,
    growthStage: input.growthStage,
    plantingDate: input.plantingDate || 'Not provided',
    previousCrop: input.previousCrop || 'Not provided',
    season: input.season || 'Current local season',
    symptomCategories: input.symptomCategory,
    symptomsDescription: input.symptomsDescription,
    imageAttached: Boolean(input.leafImage),
    treatmentPreference: input.treatmentPreference,
    budgetTier: input.budgetTier,
    responseLanguage: input.responseLanguage,
    weatherSummary: {
      source: weather.source,
      current: weather.current,
      bestSprayWindow: weather.sprayWindow.bestDay,
      next3Days: weather.daily.slice(0, 3),
    },
  };
  return `Generate a localized structured crop advisory report for this field snapshot:\n${JSON.stringify(safeContext, null, 2)}`;
}

async function callGemini(
  input: GenerateAdvisoryInput,
  weather: WeatherSnapshot
): Promise<AiAdvisoryResponse> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.geminiModel)}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;
  const parts: Array<Record<string, unknown>> = [{ text: buildUserPrompt(input, weather) }];

  if (input.leafImage) {
    const base64Data = input.leafImage.dataUrl.split(',')[1];
    if (base64Data) {
      parts.push({
        inline_data: {
          mime_type: input.leafImage.mimeType,
          data: base64Data,
        },
      });
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.llmTimeoutMs);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: config.aiTemperature,
          responseMimeType: 'application/json',
        },
      }),
    });
    if (!res.ok) {
      throw new Error(`Gemini API HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) throw new Error('Gemini returned empty content');
    const json = JSON.parse(rawText);
    const parsed = AiAdvisoryResponseSchema.parse(json);
    return applyServerSafetyGuardrails({ ...parsed, source: 'gemini' });
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenAI(
  input: GenerateAdvisoryInput,
  weather: WeatherSnapshot
): Promise<AiAdvisoryResponse> {
  const userContent: Array<Record<string, unknown>> = [
    { type: 'text', text: buildUserPrompt(input, weather) },
  ];
  if (input.leafImage) {
    userContent.push({
      type: 'image_url',
      image_url: { url: input.leafImage.dataUrl },
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.llmTimeoutMs);
  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.openaiApiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: config.openaiModel,
        temperature: config.aiTemperature,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userContent },
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`OpenAI API HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawText = data.choices?.[0]?.message?.content;
    if (!rawText) throw new Error('OpenAI returned empty content');
    const json = JSON.parse(rawText);
    const parsed = AiAdvisoryResponseSchema.parse(json);
    return applyServerSafetyGuardrails({ ...parsed, source: 'openai' });
  } finally {
    clearTimeout(timer);
  }
}

export async function generateCropAdvisory(
  input: GenerateAdvisoryInput,
  weather: WeatherSnapshot
): Promise<AiAdvisoryResponse> {
  if (config.geminiApiKey) {
    try {
      return await callGemini(input, weather);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown Gemini error';
      return generateDeterministicAdvisory(input, weather, `Live Gemini call fell back safely (${msg}).`);
    }
  }

  if (config.openaiApiKey) {
    try {
      return await callOpenAI(input, weather);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown OpenAI error';
      return generateDeterministicAdvisory(input, weather, `Live OpenAI call fell back safely (${msg}).`);
    }
  }

  return generateDeterministicAdvisory(
    input,
    weather,
    'No LLM API key configured in this environment — generated using AgriSense deterministic agronomic rules.'
  );
}

export async function generateFollowUpAnswer(params: {
  question: string;
  cropName: string;
  growthStage: string;
  advisory: AiAdvisoryResponse;
  weather: WeatherSnapshot;
  history: AdvisoryMessage[];
  plotAreaLabel: string;
}): Promise<{ reply: string; source: 'gemini' | 'openai' | 'fallback' }> {
  const { question, cropName, growthStage, advisory, weather, history, plotAreaLabel } = params;

  const contextPrompt = `You are AgriSense AI follow-up assistant helping a farmer understand their active advisory report for ${cropName} (${growthStage}, ${plotAreaLabel}).
Active Advisory Summary: ${advisory.summary}
Severity: ${advisory.severity_level}
Treatments: ${JSON.stringify(advisory.treatment_options)}
Weather & Spray Window: ${weather.current.temperatureC}C, ${weather.current.humidityPct}% RH, ${weather.sprayWindow.summary}

Rules:
- Stay concise, practical, and directly grounded in the advisory above.
- Never recommend banned/restricted pesticides.
- Mention PPE and pre-harvest interval when discussing chemicals.
- Do not fabricate exact lab measurements.`;

  if (config.geminiApiKey) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.llmTimeoutMs);
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.geminiModel)}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;
      const contents = [
        ...history.slice(-6).map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        { role: 'user', parts: [{ text: question }] },
      ];
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          system_instruction: { parts: [{ text: contextPrompt }] },
          contents,
          generationConfig: { temperature: config.aiTemperature },
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) return { reply: text, source: 'gemini' };
      }
    } catch {
      // Fall back to deterministic reply
    } finally {
      clearTimeout(timer);
    }
  }

  if (config.openaiApiKey) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.llmTimeoutMs);
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.openaiApiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: config.openaiModel,
          temperature: config.aiTemperature,
          messages: [
            { role: 'system', content: contextPrompt },
            ...history.slice(-6).map((m) => ({ role: m.role, content: m.content })),
            { role: 'user', content: question },
          ],
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data.choices?.[0]?.message?.content?.trim();
        if (text) return { reply: text, source: 'openai' };
      }
    } catch {
      // Fall back to deterministic reply
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    reply: generateDeterministicFollowUpReply(
      question,
      cropName,
      advisory.severity_level,
      advisory,
      weather,
      plotAreaLabel
    ),
    source: 'fallback',
  };
}
