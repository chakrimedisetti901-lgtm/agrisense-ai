import type {
  AiAdvisoryResponse,
  GenerateAdvisoryInput,
  LikelyCause,
  TreatmentOption,
  WeatherSnapshot,
} from '../shared/schemas.js';
import type { SeverityLevel } from '../shared/constants.js';
import { estimateCropAgeDays, toAcres } from '../shared/sprayWindow.js';

export const SAFETY_DISCLAIMER =
  'Safety & Verification Notice: Dosage ranges are general agronomic guidelines and vary by formulation label and local regulations. Always wear protective equipment (gloves, mask, eye protection, long sleeves), follow label pre-harvest intervals (PHI), avoid banned/restricted pesticides, and confirm severe or rapidly spreading outbreaks with your local agricultural extension officer or Krishi Vigyan Kendra (KVK).';

interface NutrientProfile {
  n: number;
  p: number;
  k: number;
  micro: number;
}

function getCropNutrientProfile(cropName: string, soilType: string): NutrientProfile {
  const crop = cropName.toLowerCase();
  let base: NutrientProfile = { n: 68, p: 42, k: 52, micro: 28 };
  if (crop.includes('rice') || crop.includes('paddy')) base = { n: 80, p: 40, k: 45, micro: 35 };
  else if (crop.includes('wheat')) base = { n: 76, p: 46, k: 38, micro: 26 };
  else if (crop.includes('cotton')) base = { n: 72, p: 44, k: 66, micro: 38 };
  else if (crop.includes('tomato') || crop.includes('chili') || crop.includes('brinjal'))
    base = { n: 65, p: 58, k: 78, micro: 48 };
  else if (crop.includes('groundnut') || crop.includes('soybean') || crop.includes('pulse') || crop.includes('chickpea'))
    base = { n: 32, p: 64, k: 48, micro: 40 };
  else if (crop.includes('sugarcane') || crop.includes('banana')) base = { n: 86, p: 50, k: 84, micro: 42 };
  else if (crop.includes('maize')) base = { n: 78, p: 48, k: 50, micro: 32 };

  if (soilType === 'Sandy') {
    base.n = Math.min(98, base.n + 10);
    base.k = Math.min(95, base.k + 8);
  } else if (soilType === 'Black (Regur)') {
    base.micro = Math.min(95, base.micro + 10);
    base.k = Math.max(25, base.k - 8);
  } else if (soilType === 'Red' || soilType === 'Laterite') {
    base.p = Math.min(95, base.p + 10);
    base.micro = Math.min(95, base.micro + 8);
  }
  return base;
}

export function generateDeterministicAdvisory(
  input: GenerateAdvisoryInput,
  weather: WeatherSnapshot,
  fallbackReason = 'No external LLM API key configured — using local agronomic rule engine.'
): AiAdvisoryResponse {
  const categories = input.symptomCategory;
  const desc = input.symptomsDescription.toLowerCase();
  const cropAge = estimateCropAgeDays(input.plantingDate);
  const acres = Math.max(0.05, toAcres(input.plotArea, input.areaUnit));
  const sprayLitres = Math.round(acres * 160); // ~150-180 L/acre baseline
  const humidity = weather.current.humidityPct;
  const rainSoon = weather.daily.slice(0, 2).some((d) => d.rainProbPct >= 50);

  const hasYellowing =
    categories.includes('Leaf Discoloration / Yellowing') ||
    /yellow|chloros|pale|nitrogen|iron/.test(desc);
  const hasSpots =
    categories.includes('Spots / Lesions') ||
    /spot|lesion|blight|rust|mildew|brown|black dot|fung/.test(desc);
  const hasWilting =
    categories.includes('Wilting / Drooping') || /wilt|droop|curl|dry edge/.test(desc);
  const hasPests =
    categories.includes('Visible Insects / Pests') ||
    /aphid|thrip|mite|borer|worm|whitefly|hopper|bug|larva|insect|chew/.test(desc);
  const hasStunted =
    categories.includes('Stunted Growth') || /stunt|short|weak|poor growth/.test(desc);
  const hasRot =
    categories.includes('Root / Stem Rot') || /rot|mushy|ooze|collar|damping/.test(desc);
  const hasFruitDrop =
    categories.includes('Fruit Drop / Damage') || /drop|flower|pod|fruit|rot end|crack/.test(desc);
  const isPlanningOnly =
    categories.includes('Soil / Nutrient Planning (No Symptoms)') &&
    !hasYellowing &&
    !hasSpots &&
    !hasWilting &&
    !hasPests &&
    !hasRot &&
    !hasFruitDrop;

  // Severity scoring
  let severityScore = 1;
  if (hasRot || (hasWilting && hasFruitDrop)) severityScore += 3;
  if (hasSpots && humidity >= 70) severityScore += 2;
  if (hasPests) severityScore += 2;
  if (hasWilting) severityScore += 1;
  if (hasFruitDrop) severityScore += 1;
  if (hasYellowing || hasStunted) severityScore += 1;
  if (/rapid|spread|severe|50%|half|dying|heavy|emergency/.test(desc)) severityScore += 2;
  if (isPlanningOnly) severityScore = 1;

  const severity: SeverityLevel =
    severityScore >= 5 ? 'High' : severityScore >= 3 ? 'Moderate' : 'Low';

  const likelyCauses: LikelyCause[] = [];

  if (hasSpots) {
    likelyCauses.push({
      name: humidity >= 70 ? 'Fungal Leaf Spot / Blight (humidity-driven)' : 'Fungal or Bacterial Leaf Spot Complex',
      confidence: humidity >= 70 ? 'High' : 'Medium',
      reasoning: `Visible leaf spots/lesions on ${input.cropName} during ${input.growthStage.toLowerCase()} with ${humidity}% current humidity strongly favors spore germination and foliar infection.`,
    });
  }
  if (hasPests) {
    likelyCauses.push({
      name: /borer|worm|larva/.test(desc)
        ? 'Lepidopteran Borer / Caterpillar Pressure'
        : 'Sucking Pest Infestation (Aphids / Thrips / Whitefly / Mites)',
      confidence: 'High',
      reasoning: `Reported insect activity combined with ${input.cropName} canopy conditions at ${input.growthStage} warrants immediate threshold scouting on 10–15 random plants per plot.`,
    });
  }
  if (hasRot) {
    likelyCauses.push({
      name: 'Soil-Borne Root / Collar Rot (Pythium / Phytophthora / Fusarium)',
      confidence: 'High',
      reasoning: `Stem/root rot risk escalates under ${input.irrigationType} irrigation on ${input.soilType} soil, especially where standing moisture or high humidity persists.`,
    });
  }
  if (hasYellowing) {
    likelyCauses.push({
      name: 'Nitrogen, Iron, or Magnesium Deficiency (or Early Viral/Root Stress)',
      confidence: 'Medium',
      reasoning: `${input.soilType} soils often show mobile nitrogen leaching or micronutrient lock-up; yellowing on older leaves points to N/Mg deficiency, while newer leaf yellowing suggests Fe/Zn deficiency.`,
    });
  }
  if (hasWilting) {
    likelyCauses.push({
      name: 'Moisture Stress, Vascular Wilt, or Root-Zone Oxygen Deficit',
      confidence: 'Medium',
      reasoning: `Wilting during ${weather.current.temperatureC}°C daytime conditions can stem from uneven ${input.irrigationType} watering, root damage, or early vascular pathogens.`,
    });
  }
  if (hasFruitDrop) {
    likelyCauses.push({
      name: 'Heat/Moisture Shock, Boron-Calcium Imbalance, or Blossom Pest Damage',
      confidence: 'Medium',
      reasoning: `Flower/fruit drop during ${input.growthStage} commonly follows abrupt weather swings, calcium/boron shortage, or hidden thrips/borer feeding.`,
    });
  }
  if (hasStunted || isPlanningOnly || likelyCauses.length === 0) {
    likelyCauses.push({
      name: isPlanningOnly
        ? `Proactive ${input.growthStage} Nutrient & Canopy Management`
        : 'Soil Structure / Balanced Nutrient Deficit',
      confidence: 'Medium',
      reasoning: `Optimizing split NPK and organic matter suited to ${input.soilType} soil and ${input.irrigationType} irrigation maximizes vigor for ${input.cropName}.`,
    });
  }

  const organicOptions: TreatmentOption[] = [];
  const bioOptions: TreatmentOption[] = [];
  const chemicalOptions: TreatmentOption[] = [];

  if (hasSpots || hasRot) {
    organicOptions.push({
      type: 'Organic',
      product_or_practice: 'Sanitation + Copper-free Botanical Extract (Neem Oil 1500 ppm + Soap)',
      dosage_guidance: `2.5–3 mL/L water (~${Math.round(sprayLitres * 0.0027)} L in ~${sprayLitres} L for ${input.plotArea} ${input.areaUnit})`,
      timing_notes: `Apply during ${weather.sprayWindow.bestDay.recommendedHours} on ${weather.sprayWindow.bestDay.label}. Repeat after 7–10 days if humidity stays high.`,
      safety_interval: '0–1 day pre-harvest; avoid spraying in hot midday sun.',
    });
    bioOptions.push({
      type: 'Biological',
      product_or_practice: hasRot
        ? 'Trichoderma viride / T. harzianum Soil Drench'
        : 'Bacillus subtilis or Pseudomonas fluorescens Foliar Spray',
      dosage_guidance: hasRot
        ? `2–2.5 kg/ha mixed with 100 kg well-decomposed FYM (or 4–5 g/L root drench)`
        : `5 g/L water (approx. ${Math.round(sprayLitres * 0.005)} kg for this plot)`,
      timing_notes: 'Best applied in late afternoon or cloudy morning into moist soil; do not tank-mix with chemical fungicides.',
      safety_interval: '0 days (non-toxic biological agent); wear dust mask while mixing.',
    });
    chemicalOptions.push({
      type: 'Chemical',
      product_or_practice: hasRot
        ? 'Registered Copper Oxychloride (50% WP) protective drench (verify local crop label)'
        : 'Registered Mancozeb (75% WP) or Azoxystrobin broad-spectrum fungicide (follow local label)',
      dosage_guidance: 'Copper Oxychloride: 2.5–3 g/L water; Mancozeb: 2–2.5 g/L water (never exceed label max rate).',
      timing_notes: rainSoon
        ? `Delay foliar spray — rain probability is elevated in the next 48h. Best slot: ${weather.sprayWindow.bestDay.label} (${weather.sprayWindow.bestDay.recommendedHours}).`
        : `Spray thoroughly covering lower leaf surfaces during ${weather.sprayWindow.bestDay.recommendedHours}.`,
      safety_interval: '7–14 days pre-harvest interval (PHI) — wear gloves, N95 mask, goggles, and long sleeves.',
    });
  }

  if (hasPests) {
    organicOptions.push({
      type: 'Organic',
      product_or_practice: 'Cold-Pressed Neem Oil / Azadirachtin (1500–3000 ppm) + Yellow/Blue Sticky Traps',
      dosage_guidance: `Neem Oil 3–5 mL/L water with mild emulsifier; 12–15 sticky traps/acre`,
      timing_notes: 'Place traps just above crop canopy; spray late evening to protect honeybees and pollinators.',
      safety_interval: '1 day pre-harvest; minimal risk to beneficial insects after drying.',
    });
    bioOptions.push({
      type: 'Biological',
      product_or_practice: /borer|worm|larva/.test(desc)
        ? 'Bacillus thuringiensis (Bt kurstaki) + Pheromone Traps'
        : 'Beauveria bassiana / Verticillium lecanii Bio-insecticide',
      dosage_guidance: /borer|worm|larva/.test(desc)
        ? 'Bt: 1.5–2 g/L water; install 4–5 pheromone traps/acre'
        : 'Bio-insecticide: 4–5 g/L water in high-humidity evening conditions',
      timing_notes: 'Most effective on young larval stages; avoid spraying during bright UV midday light.',
      safety_interval: '0–1 day; wear protective mask and gloves during preparation.',
    });
    chemicalOptions.push({
      type: 'Chemical',
      product_or_practice: /borer|worm|larva/.test(desc)
        ? 'Registered Spinosad (45% SC) or Emamectin Benzoate (5% SG) (low-impact targeted option)'
        : 'Registered Imidacloprid (alternate mode of action) or Insecticidal Soap / Acetamiprid per local crop label',
      dosage_guidance: 'Verify exact registered label rate for your crop; avoid exceeding 1–2 sprays per season to prevent resistance.',
      timing_notes: `Spray only if pest exceeds Economic Threshold Level (ETL). Best slot: ${weather.sprayWindow.bestDay.label}, avoiding flowering bee activity hours.`,
      safety_interval: '7–14 days PHI depending on product label; use full PPE (gloves, mask, eye shield).',
    });
  }

  if (hasYellowing || hasStunted || hasFruitDrop || isPlanningOnly || organicOptions.length === 0) {
    organicOptions.push({
      type: 'Organic',
      product_or_practice: 'Well-Decomposed Vermicompost / Enriched FYM + Seaweed Extract Foliar Tonic',
      dosage_guidance: `Compost: 0.5–1 tonne/acre (or 25–30 g/plant top-dress); Seaweed: 2–3 mL/L water`,
      timing_notes: 'Apply compost around the root zone followed by light irrigation to activate soil microbes.',
      safety_interval: '0 days — safe for edible crops and organic certification.',
    });
    bioOptions.push({
      type: 'Biological',
      product_or_practice: 'Rhizobium / Azotobacter + PSB (Phosphate-Solubilizing Bacteria) Consortium',
      dosage_guidance: '1–2 L liquid biofertilizer/acre via drip/soil drench mixed with compost',
      timing_notes: 'Apply in cool morning hours to moist soil; keep away from strong chemical fertilizers for 5 days.',
      safety_interval: '0 days; store biofertilizer in cool shade.',
    });
    chemicalOptions.push({
      type: 'Chemical',
      product_or_practice: hasFruitDrop
        ? 'Water-Soluble Calcium Nitrate + Chelated Boron Foliar Support'
        : 'Balanced Split NPK (e.g., 19:19:19) + Chelated Zinc/Iron Micronutrient Spray',
      dosage_guidance: hasFruitDrop
        ? 'Calcium Nitrate: 3–4 g/L; Solubor (Boron): 0.5–1 g/L water'
        : 'Water-soluble 19:19:19: 3–5 g/L foliar; ZnSO₄ (0.5%) + lime only if deficiency confirmed',
      timing_notes: `Avoid spraying in peak heat (${Math.round(weather.current.temperatureC)}°C). Use split soil doses before irrigation rather than one heavy dose.`,
      safety_interval: '0–3 days for foliar nutrients; wear gloves and avoid inhalation of fine powder.',
    });
  }

  // Order treatment options based on farmer preference
  let treatmentOptions: TreatmentOption[] = [];
  if (input.treatmentPreference === 'Organic / Natural First') {
    treatmentOptions = [...organicOptions, ...bioOptions];
    if (severity === 'High') {
      treatmentOptions.push(...chemicalOptions.slice(0, 1));
    }
  } else if (input.treatmentPreference === 'Conventional / Fast-Acting') {
    treatmentOptions = [...chemicalOptions, ...bioOptions, ...organicOptions.slice(0, 1)];
  } else {
    // Integrated (Balanced)
    treatmentOptions = [
      ...organicOptions.slice(0, 1),
      ...bioOptions.slice(0, 1),
      ...chemicalOptions.slice(0, 1),
      ...organicOptions.slice(1, 2),
      ...chemicalOptions.slice(1, 2),
    ];
  }
  treatmentOptions = treatmentOptions.slice(0, 6);

  const immediateActions: string[] = [
    `Inspect 15–20 random ${input.cropName} plants across four corners and the center of the ${input.plotArea} ${input.areaUnit} plot to map whether symptoms are patchy or widespread.`,
    hasRot || hasWilting
      ? `Pause over-irrigation immediately and clear clogged field drainage channels around ${input.soilType} soil beds.`
      : `Remove and destroy heavily damaged leaves or fallen fruit outside the field perimeter to cut inoculum.`,
    `Follow the current spraying forecast: ${weather.sprayWindow.summary}`,
    input.leafImage
      ? 'Compare your uploaded leaf photo against underside leaf surfaces with a hand lens for tiny mites, eggs, or powdery spore growth.'
      : 'Take close-up daylight photos of both upper and lower leaf surfaces next time to track recovery over 5–7 days.',
    input.budgetTier === 'Low-Cost / Smallholder'
      ? 'Prioritize low-cost cultural hygiene, sticky traps, and neem/bio preparations first before purchasing synthetic chemicals.'
      : 'Record exact application date, tank volume, and nozzle calibration so follow-up efficacy can be measured accurately.',
  ];

  const preventiveChecklist: string[] = [
    'Scout twice weekly during early morning hours and note new symptom spread percentage.',
    `Adjust ${input.irrigationType} watering to keep root zones evenly moist without leaf wetness late in the evening.`,
    'Maintain 20–30 cm weed-free bunds around the plot to eliminate alternate pest and virus hosts.',
    `Split remaining nitrogen/potash nutrition rather than applying heavy single doses in ${input.soilType} soil.`,
    'Clean pruning tools and boots between plots to prevent cross-field fungal or bacterial transfer.',
    'Plan next-season rotation (avoid repeating the same crop family after ' + (input.previousCrop || input.cropName) + ').',
  ];

  const cropAgeText = cropAge !== null ? ` (~${cropAge} days after planting)` : '';
  const langNote =
    input.responseLanguage !== 'English'
      ? ` (Preferred language: ${input.responseLanguage} — connect a GEMINI_API_KEY or OPENAI_API_KEY for full native-language narrative generation.)`
      : '';

  const summary =
    `${input.cropName} in ${input.growthStage}${cropAgeText} at ${input.locationName} shows ${severity.toLowerCase()}-severity advisory indicators on ${input.soilType} soil (${input.irrigationType}). ` +
    `With current weather at ${weather.current.temperatureC}°C, ${weather.current.humidityPct}% humidity, and ${weather.sprayWindow.currentRating.toLowerCase()} spraying conditions, ` +
    `this ${input.treatmentPreference.toLowerCase()} plan combines immediate cultural checks with targeted dosage ranges sized for ${input.plotArea} ${input.areaUnit}.${langNote}`;

  const nutrients = getCropNutrientProfile(input.cropName, input.soilType);

  return {
    summary,
    likely_causes: likelyCauses.slice(0, 4),
    severity_level: severity,
    immediate_actions: immediateActions,
    treatment_options: treatmentOptions,
    preventive_checklist: preventiveChecklist,
    when_to_escalate:
      `Contact your local agricultural extension officer or certified agronomist immediately if more than 20–25% of plants show rapid spread over 48 hours, if stem/root vascular browning appears when sliced open, if pests survive two properly timed treatments, or if you plan to apply any restricted-use chemical near harvest.`,
    nutrient_focus: [
      { nutrient: 'Nitrogen (N)', recommended: nutrients.n, typicalBaseline: 55, unit: 'index' },
      { nutrient: 'Phosphorus (P)', recommended: nutrients.p, typicalBaseline: 45, unit: 'index' },
      { nutrient: 'Potassium (K)', recommended: nutrients.k, typicalBaseline: 50, unit: 'index' },
      { nutrient: 'Micronutrients', recommended: nutrients.micro, typicalBaseline: 30, unit: 'index' },
    ],
    safety_disclaimer: SAFETY_DISCLAIMER,
    source: 'fallback',
    fallback_reason: fallbackReason,
  };
}

export function generateDeterministicFollowUpReply(
  question: string,
  cropName: string,
  severity: SeverityLevel,
  advisory: AiAdvisoryResponse,
  weather: WeatherSnapshot,
  plotAreaLabel: string
): string {
  const q = question.toLowerCase();

  if (/organic|natural|neem|chemical.?free|home|bio/.test(q)) {
    const organic = advisory.treatment_options.filter((t) => t.type !== 'Chemical');
    if (organic.length > 0) {
      const list = organic
        .map((t) => `• **${t.product_or_practice}** (${t.type}): ${t.dosage_guidance}. ${t.timing_notes}`)
        .join('\n');
      return `Here are the organic/biological options tailored for your ${cropName} plan:\n\n${list}\n\nAlways spray neem or bio-agents during early morning or late evening to protect beneficial pollinators and avoid rapid breakdown in sunlight.`;
    }
  }

  if (/dose|dosage|acre|hectare|plot|litre|liter|water|mix|tank|small|pump/.test(q)) {
    return (
      `For a standard 15-litre knapsack sprayer on **${plotAreaLabel}** of ${cropName}:\n\n` +
      `• General rule: mix **150–180 L water per acre** (approx. 10–12 knapsack tanks/acre, or ~25 tanks/hectare).\n` +
      `• If you have a smaller plot (e.g., 0.25 acre / 1,000 m²), prepare roughly **38–45 L of total spray solution** (~3 tanks).\n` +
      `• Key dosage ranges from your plan:\n` +
      advisory.treatment_options
        .slice(0, 3)
        .map((t) => `  - **${t.product_or_practice}**: ${t.dosage_guidance}`)
        .join('\n') +
      `\n\nAlways measure liquid/powder with a calibrated cap and test compatibility in a small jar before mixing.`
    );
  }

  if (/harvest|wait|safe|interval|phi|eat|days|toxic/.test(q)) {
    const list = advisory.treatment_options
      .map((t) => `• **${t.product_or_practice}** (${t.type}): ${t.safety_interval}`)
      .join('\n');
    return `Pre-harvest safety intervals (PHI) for the treatments in your ${cropName} report:\n\n${list}\n\nWear gloves, mask, and eye protection during mixing and spraying, and wash produce thoroughly before market or consumption.`;
  }

  if (/rain|weather|wind|spray|when|today|tomorrow/.test(q)) {
    return (
      `Current weather for your field is **${weather.current.temperatureC}°C**, **${weather.current.humidityPct}% humidity**, ` +
      `wind **${weather.current.windSpeedKmh} km/h**, and **${weather.current.rainProbPct}% rain chance** today.\n\n` +
      `• **Spray Rating Today:** ${weather.sprayWindow.currentRating}\n` +
      `• **Best Window This Week:** ${weather.sprayWindow.bestDay.label} (${weather.sprayWindow.bestDay.recommendedHours})\n` +
      `• **Why:** ${weather.sprayWindow.bestDay.reasons.join('; ')}.\n\n` +
      `Avoid foliar spraying if rain is expected within 4 hours or winds exceed 18–20 km/h.`
    );
  }

  return (
    `Based on your **${severity}**-severity ${cropName} advisory:\n\n` +
    `• **Top likely cause:** ${advisory.likely_causes[0]?.name ?? 'Field stress'} (${advisory.likely_causes[0]?.confidence ?? 'Medium'} confidence).\n` +
    `• **First step right now:** ${advisory.immediate_actions[0]}\n` +
    `• **Recommended spray slot:** ${weather.sprayWindow.bestDay.label} — ${weather.sprayWindow.bestDay.recommendedHours}.\n` +
    `• **Escalation reminder:** ${advisory.when_to_escalate}\n\n` +
    `Feel free to ask specifically about **organic substitutes**, **dosage for a smaller tank/plot**, **weather timing**, or **pre-harvest waiting periods**.`
  );
}
