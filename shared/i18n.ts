import type { UiLanguageCode } from './constants.js';

export interface UiDictionary {
  appName: string;
  appTagline: string;
  nav: {
    dashboard: string;
    newAdvisory: string;
    weatherAlerts: string;
    history: string;
    settings: string;
  };
  actions: {
    save: string;
    cancel: string;
    delete: string;
    printPlan: string;
    generateAdvisory: string;
    useMyLocation: string;
    followUpChat: string;
    viewReport: string;
    guestDemo: string;
    signIn: string;
    register: string;
    signOut: string;
    addPlot: string;
    resetFilters: string;
  };
  kpi: {
    temperature: string;
    rainChance: string;
    activeAlerts: string;
    savedPlans: string;
  };
  severity: {
    Low: string;
    Moderate: string;
    High: string;
  };
  spray: {
    title: string;
    Optimal: string;
    Caution: string;
    Avoid: string;
    bestWindow: string;
  };
  sections: {
    summary: string;
    likelyCauses: string;
    immediateActions: string;
    treatments: string;
    preventiveChecklist: string;
    whenToEscalate: string;
    weatherContext: string;
    nutrientComparison: string;
  };
  common: {
    loading: string;
    fallbackBannerTitle: string;
    weatherFallbackNote: string;
    noAdvisories: string;
    guestBadge: string;
    offlineFriendly: string;
  };
}

const en: UiDictionary = {
  appName: 'AgriSense AI',
  appTagline: 'Localized Crop Advisory Workspace',
  nav: {
    dashboard: 'Dashboard',
    newAdvisory: 'New Advisory',
    weatherAlerts: 'Weather & Alerts',
    history: 'History',
    settings: 'Settings',
  },
  actions: {
    save: 'Save Changes',
    cancel: 'Cancel',
    delete: 'Delete',
    printPlan: 'Print / Export PDF',
    generateAdvisory: 'Generate Advisory Plan',
    useMyLocation: 'Use My Location',
    followUpChat: 'Follow-Up Chat',
    viewReport: 'View Plan',
    guestDemo: 'Continue as Guest Demo',
    signIn: 'Sign In',
    register: 'Create Account',
    signOut: 'Sign Out',
    addPlot: 'Add Farm Plot',
    resetFilters: 'Reset Filters',
  },
  kpi: {
    temperature: 'Temperature',
    rainChance: 'Rain Chance',
    activeAlerts: 'Active Alerts',
    savedPlans: 'Saved Plans',
  },
  severity: {
    Low: 'Low',
    Moderate: 'Moderate',
    High: 'High',
  },
  spray: {
    title: 'Best Spraying Window',
    Optimal: 'Optimal',
    Caution: 'Caution',
    Avoid: 'Avoid',
    bestWindow: 'Recommended Window',
  },
  sections: {
    summary: 'Executive Summary',
    likelyCauses: 'Likely Causes & Confidence',
    immediateActions: 'Immediate Field Actions',
    treatments: 'Treatment Options & Safety Intervals',
    preventiveChecklist: '14–30 Day Preventive Checklist',
    whenToEscalate: 'When to Escalate to an Agronomist',
    weatherContext: 'Weather Snapshot',
    nutrientComparison: 'Estimated Soil Nutrient Focus',
  },
  common: {
    loading: 'Loading field data…',
    fallbackBannerTitle: 'Deterministic Agronomic Fallback Active',
    weatherFallbackNote: 'Using regional seasonal estimate because live weather service is unreachable.',
    noAdvisories: 'No advisory plans match your current filter.',
    guestBadge: 'Guest Demo',
    offlineFriendly: 'Low-bandwidth ready',
  },
};

// Regional UI label packs (cleanly structured for expansion without refactoring components)
const hi: UiDictionary = {
  ...en,
  appTagline: 'स्थानीय फसल सलाह कार्यक्षेत्र',
  nav: {
    dashboard: 'डैशबोर्ड',
    newAdvisory: 'नई सलाह',
    weatherAlerts: 'मौसम व अलर्ट',
    history: 'इतिहास',
    settings: 'सेटिंग्स',
  },
  kpi: {
    temperature: 'तापमान',
    rainChance: 'बारिश संभावना',
    activeAlerts: 'सक्रिय अलर्ट',
    savedPlans: 'सहेजी योजनाएं',
  },
  severity: { Low: 'कम', Moderate: 'मध्यम', High: 'उच्च' },
  spray: { ...en.spray, title: 'सर्वोत्तम छिड़काव समय', Optimal: 'उत्तम', Caution: 'सावधानी', Avoid: 'टालें' },
};

const te: UiDictionary = {
  ...en,
  appTagline: 'స్థానిక పంట సలహా వేదిక',
  nav: {
    dashboard: 'డాష్‌బోర్డ్',
    newAdvisory: 'కొత్త సలహా',
    weatherAlerts: 'వాతావరణం & అలర్ట్‌లు',
    history: 'చరిత్ర',
    settings: 'సెట్టింగ్‌లు',
  },
  kpi: {
    temperature: 'ఉష్ణోగ్రత',
    rainChance: 'వర్ష సూచన',
    activeAlerts: 'యాక్టివ్ అలర్ట్‌లు',
    savedPlans: 'సేవ్ చేసిన ప్లాన్‌లు',
  },
  severity: { Low: 'తక్కువ', Moderate: 'మధ్యస్థం', High: 'అధికం' },
  spray: { ...en.spray, title: 'ఉత్తమ పిచికారీ సమయం', Optimal: 'అనుకూలం', Caution: 'జాగ్రత్త', Avoid: 'నివారించండి' },
};

const ta: UiDictionary = {
  ...en,
  appTagline: 'உள்ளூர் பயிர் ஆலோசனை மையம்',
  nav: {
    dashboard: 'முகப்பு',
    newAdvisory: 'புதிய ஆலோசனை',
    weatherAlerts: 'வானிலை & எச்சரிக்கை',
    history: 'வரலாறு',
    settings: 'அமைப்புகள்',
  },
  kpi: {
    temperature: 'வெப்பநிலை',
    rainChance: 'மழை வாய்ப்பு',
    activeAlerts: 'எச்சரிக்கைகள்',
    savedPlans: 'சேமித்த திட்டங்கள்',
  },
  severity: { Low: 'குறைவு', Moderate: 'நடுத்தரம்', High: 'அதிகம்' },
  spray: { ...en.spray, title: 'சிறந்த தெளிப்பு நேரம்', Optimal: 'உகந்தது', Caution: 'எச்சரிக்கை', Avoid: 'தவிர்க்கவும்' },
};

const kn: UiDictionary = {
  ...en,
  appTagline: 'ಸ್ಥಳೀಯ ಬೆಳೆ ಸಲಹಾ ವೇದಿಕೆ',
  nav: {
    dashboard: 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
    newAdvisory: 'ಹೊಸ ಸಲಹೆ',
    weatherAlerts: 'ಹವಾಮಾನ & ಎಚ್ಚರಿಕೆ',
    history: 'ಇತಿಹಾಸ',
    settings: 'ಸೆಟ್ಟಿಂಗ್‌ಗಳು',
  },
  kpi: {
    temperature: 'ತಾಪಮಾನ',
    rainChance: 'ಮಳೆ ಸಾಧ್ಯತೆ',
    activeAlerts: 'ಸಕ್ರಿಯ ಎಚ್ಚರಿಕೆಗಳು',
    savedPlans: 'ಉಳಿಸಿದ ಯೋಜನೆಗಳು',
  },
  severity: { Low: 'ಕಡಿಮೆ', Moderate: 'ಮಧ್ಯಮ', High: 'ಹೆಚ್ಚು' },
  spray: { ...en.spray, title: 'ಉತ್ತಮ ಸಿಂಪಡಣೆ ಸಮಯ', Optimal: 'ಸೂಕ್ತ', Caution: 'ಎಚ್ಚರಿಕೆ', Avoid: 'ತಪ್ಪಿಸಿ' },
};

const mr: UiDictionary = {
  ...en,
  appTagline: 'स्थानिक पीक सल्ला कार्यक्षेत्र',
  nav: {
    dashboard: 'डॅशबोर्ड',
    newAdvisory: 'नवीन सल्ला',
    weatherAlerts: 'हवामान व सूचना',
    history: 'इतिहास',
    settings: 'सेटिंग्ज',
  },
  kpi: {
    temperature: 'तापमान',
    rainChance: 'पाऊस शक्यता',
    activeAlerts: 'सक्रिय सूचना',
    savedPlans: 'जतन योजना',
  },
  severity: { Low: 'कमी', Moderate: 'मध्यम', High: 'उच्च' },
  spray: { ...en.spray, title: 'सर्वोत्तम फवारणी वेळ', Optimal: 'उत्तम', Caution: 'सावधगिरी', Avoid: 'टाळा' },
};

export const I18N_DICTIONARIES: Record<UiLanguageCode, UiDictionary> = {
  en,
  hi,
  te,
  ta,
  kn,
  mr,
};

export function getDictionary(code: UiLanguageCode | undefined): UiDictionary {
  if (code && code in I18N_DICTIONARIES) {
    return I18N_DICTIONARIES[code];
  }
  return en;
}
