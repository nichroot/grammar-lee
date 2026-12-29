/**
 * Customize grammar·lee for any language pair here!
 * To adapt this for Hindi, Tamil, Telugu, Spanish, etc.,
 * update the values below and adjust the Gemini script rule in src/app/api/check/route.ts.
 */
export const APP_CONFIG = {
  appName: "grammar·lee",
  primaryLanguage: {
    code: "en" as const,
    name: "English",
    nativeLabel: "English",
  },
  secondaryLanguage: {
    code: "ml" as const,
    name: "Malayalam",
    nativeLabel: "മലയാളം",
    romanizedName: "Manglish",
    scriptDescription: "proper Malayalam Unicode script (മലയാളം ലിപി)",
  },
  placeholder: "Type or speak in English, മലയാളം, or Manglish…",
  audienceContext:
    "a father writing Facebook posts and WhatsApp messages in English and Malayalam",
};
