export type Tone = "natural" | "polite" | "casual" | "post" | "shorter";

export type OutputMode = "auto" | "en" | "ml";

export type CheckResult = {
  detectedLanguage: "en" | "ml" | "mixed";
  polishedLanguage: "en" | "ml";
  polishedText: string;
  checkTranslationLanguage: "en" | "ml";
  checkTranslation: string;
  changes: string[];
  toneNote: string;
};

export type DraftItem = {
  id: string;
  input: string;
  tone: Tone;
  outputMode: OutputMode;
  result: CheckResult;
  updatedAt: number;
};

export const TONE_OPTIONS: { id: Tone; label: string; hint: string }[] = [
  { id: "natural", label: "Natural", hint: "Clear, everyday phrasing" },
  { id: "polite", label: "Polite", hint: "Respectful & warm" },
  { id: "casual", label: "WhatsApp", hint: "Friendly & relaxed" },
  { id: "post", label: "Facebook", hint: "Clean & engaging post" },
  { id: "shorter", label: "Shorter", hint: "Tight & to the point" },
];

export const OUTPUT_MODES: { id: OutputMode; label: string }[] = [
  { id: "auto", label: "Keep language" },
  { id: "en", label: "To English" },
  { id: "ml", label: "മലയാളത്തിൽ" },
];
