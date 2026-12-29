import { NextRequest, NextResponse } from "next/server";
import { APP_CONFIG } from "@/lib/config";
import type { CheckResult, OutputMode, Tone } from "@/lib/types";

// Deploy close to India (Mumbai) for fast responses on mobile networks
export const preferredRegion = "bom1";

const MAX_INPUT_CHARS = 3000;
const GEMINI_TIMEOUT_MS = 20000;

const TONE_INSTRUCTIONS: Record<Tone, string> = {
  natural:
    "Fix grammar, spelling, punctuation, and awkward phrasing. Keep it natural, clear, and faithful to the writer's voice.",
  polite:
    "Make the message respectful, warm, and polite without sounding stiff or overly corporate.",
  casual:
    "Make it friendly, relaxed, and natural for a WhatsApp message to friends or family.",
  post:
    "Polish it so it reads smoothly and clearly as a Facebook post. Keep warmth and personality, and improve line breaks if helpful.",
  shorter:
    "Make it more concise and direct while keeping the exact core meaning and warmth.",
};

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    detectedLanguage: {
      type: "STRING",
      enum: ["en", "ml", "mixed"],
      description: "Primary language of the input text.",
    },
    polishedLanguage: {
      type: "STRING",
      enum: ["en", "ml"],
      description: "Language of polishedText.",
    },
    polishedText: {
      type: "STRING",
      description:
        "The corrected, polished, or translated message ready to copy and send.",
    },
    checkTranslationLanguage: {
      type: "STRING",
      enum: ["en", "ml"],
      description:
        "Opposite language of polishedLanguage so the user can double-check the exact meaning.",
    },
    checkTranslation: {
      type: "STRING",
      description:
        "An accurate, natural translation of polishedText into checkTranslationLanguage so the user can verify meaning and tone.",
    },
    changes: {
      type: "ARRAY",
      items: { type: "STRING" },
      description:
        "0 to 4 very short, plain-English bullet points explaining what was improved (no heavy grammar jargon).",
    },
    toneNote: {
      type: "STRING",
      description:
        "One short reassuring sentence about how the message now sounds (e.g., 'Sounds warm and respectful.').",
    },
  },
  required: [
    "detectedLanguage",
    "polishedLanguage",
    "polishedText",
    "checkTranslationLanguage",
    "checkTranslation",
    "changes",
    "toneNote",
  ],
};

function isValidTone(value: unknown): value is Tone {
  return (
    value === "natural" ||
    value === "polite" ||
    value === "casual" ||
    value === "post" ||
    value === "shorter"
  );
}

function isValidOutputMode(value: unknown): value is OutputMode {
  return value === "auto" || value === "en" || value === "ml";
}

function isMostlyMalayalam(text: string): boolean {
  const malayalamCount = (text.match(/[\u0D00-\u0D7F]/g) || []).length;
  const latinCount = (text.match(/[A-Za-z]/g) || []).length;
  if (malayalamCount === 0) return false;
  return malayalamCount >= latinCount;
}

function safeParseResult(raw: string): CheckResult | null {
  try {
    const obj = JSON.parse(raw) as Partial<CheckResult>;
    if (
      typeof obj.polishedText !== "string" ||
      !obj.polishedText.trim() ||
      typeof obj.checkTranslation !== "string" ||
      !obj.checkTranslation.trim() ||
      (obj.polishedLanguage !== "en" && obj.polishedLanguage !== "ml") ||
      (obj.checkTranslationLanguage !== "en" &&
        obj.checkTranslationLanguage !== "ml")
    ) {
      return null;
    }
    return {
      detectedLanguage:
        obj.detectedLanguage === "en" ||
        obj.detectedLanguage === "ml" ||
        obj.detectedLanguage === "mixed"
          ? obj.detectedLanguage
          : "en",
      polishedLanguage: obj.polishedLanguage,
      polishedText: obj.polishedText.trim(),
      checkTranslationLanguage: obj.checkTranslationLanguage,
      checkTranslation: obj.checkTranslation.trim(),
      changes: Array.isArray(obj.changes)
        ? obj.changes.filter((c): c is string => typeof c === "string").slice(0, 4)
        : [],
      toneNote: typeof obj.toneNote === "string" ? obj.toneNote.trim() : "",
    };
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const requiredPin = process.env.APP_PIN?.trim();
    const providedPin = req.headers.get("x-app-pin")?.trim() ?? "";

    if (requiredPin && providedPin !== requiredPin) {
      return NextResponse.json(
        { error: "PIN_REQUIRED", message: "Please enter the family PIN." },
        { status: 401 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        {
          error: "MISSING_API_KEY",
          message:
            "GEMINI_API_KEY is not configured yet. Add it in .env.local (local) or Vercel Environment Variables.",
        },
        { status: 500 }
      );
    }

    let body: { text?: unknown; tone?: unknown; outputMode?: unknown };
    try {
      body = (await req.json()) as {
        text?: unknown;
        tone?: unknown;
        outputMode?: unknown;
      };
    } catch {
      return NextResponse.json(
        { error: "INVALID_JSON", message: "Invalid request body." },
        { status: 400 }
      );
    }

    const rawText = typeof body?.text === "string" ? body.text.trim() : "";
    const tone: Tone = isValidTone(body?.tone) ? body.tone : "natural";
    const outputMode: OutputMode = isValidOutputMode(body?.outputMode)
      ? body.outputMode
      : "auto";

    if (!rawText) {
      return NextResponse.json(
        { error: "EMPTY_INPUT", message: "Type or paste a message first." },
        { status: 400 }
      );
    }

    if (rawText.length > MAX_INPUT_CHARS) {
      return NextResponse.json(
        {
          error: "INPUT_TOO_LONG",
          message: `Please keep it under ${MAX_INPUT_CHARS} characters at a time.`,
        },
        { status: 400 }
      );
    }

    const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";

    const outputInstruction =
      outputMode === "en"
        ? "Write polishedText in natural English (translate if the input is Malayalam or mixed Manglish)."
        : outputMode === "ml"
          ? "Write polishedText in natural Malayalam script (translate if the input is English or Manglish written in English letters)."
          : "Keep polishedText in the same primary language as the input (if the input is Manglish—Malayalam typed in English letters—polish it into natural Malayalam script unless it is clearly meant to be English).";

    const systemPrompt = [
      `You are a kind, careful writing assistant built for ${APP_CONFIG.audienceContext}.`,
      "Never invent facts, names, or dates the writer did not intend (keep existing emojis if appropriate).",
      "Be gentle and clear in explanations—avoid intimidating grammar jargon.",
      `Tone goal: ${TONE_INSTRUCTIONS[tone]}`,
      outputInstruction,
      `Always provide checkTranslation in the OPPOSITE language of polishedText (if polishedText is ${APP_CONFIG.primaryLanguage.name}, checkTranslation MUST be natural ${APP_CONFIG.secondaryLanguage.name} script; if polishedText is ${APP_CONFIG.secondaryLanguage.name}, checkTranslation MUST be natural ${APP_CONFIG.primaryLanguage.name}). This lets the writer double-check the exact meaning and tone without opening Google Translate.`,
      `CRITICAL SCRIPT RULE: Whenever writing ${APP_CONFIG.secondaryLanguage.name} in polishedText or checkTranslation, write strictly in ${APP_CONFIG.secondaryLanguage.scriptDescription}. NEVER output ${APP_CONFIG.secondaryLanguage.romanizedName} or romanized ${APP_CONFIG.secondaryLanguage.name} in English/Latin letters.`,
    ].join("\n");

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const callGeminiOnce = async (extraInstruction?: string) => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);
      try {
        return await fetch(geminiUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: {
              parts: [
                {
                  text: extraInstruction
                    ? `${systemPrompt}\n${extraInstruction}`
                    : systemPrompt,
                },
              ],
            },
            contents: [
              {
                role: "user",
                parts: [{ text: rawText }],
              },
            ],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: "application/json",
              responseSchema: RESPONSE_SCHEMA,
            },
          }),
        });
      } finally {
        clearTimeout(timeoutId);
      }
    };

    const callGemini = async (extraInstruction?: string) => {
      const first = await callGeminiOnce(extraInstruction);
      if (first.status === 503 || first.status === 429) {
        // Brief retry for transient Gemini high-demand hiccups
        await new Promise((r) => setTimeout(r, 800));
        return callGeminiOnce(extraInstruction);
      }
      return first;
    };

    let response = await callGemini();

    if (!response.ok) {
      const errText = await response.text();
      console.error("Gemini API error:", response.status, errText);
      return NextResponse.json(
        {
          error: "GEMINI_ERROR",
          message:
            response.status === 429
              ? "Too many quick checks—please wait a moment and try again."
              : "Could not reach the writing helper right now. Please try again.",
        },
        { status: 502 }
      );
    }

    let data = await response.json();
    let candidateText =
      data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    let parsed = candidateText ? safeParseResult(candidateText) : null;

    if (!parsed) {
      return NextResponse.json(
        {
          error: "INVALID_RESPONSE",
          message: "No clean suggestion came back. Please try again.",
        },
        { status: 502 }
      );
    }

    // Retry once if Gemini slipped into Manglish OR returned the same language in both cards
    const needsRetry =
      parsed.polishedLanguage === parsed.checkTranslationLanguage ||
      (parsed.polishedLanguage === "ml" &&
        !isMostlyMalayalam(parsed.polishedText)) ||
      (parsed.checkTranslationLanguage === "ml" &&
        !isMostlyMalayalam(parsed.checkTranslation));

    if (needsRetry) {
      try {
        response = await callGemini(
          "RETRY WARNING: Ensure checkTranslationLanguage is the OPPOSITE of polishedLanguage, and write every Malayalam field strictly in pure Malayalam Unicode script (മലയാളം ലിപി) with zero romanized/Manglish words."
        );
        if (response.ok) {
          data = await response.json();
          candidateText =
            data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
          const retryParsed = candidateText
            ? safeParseResult(candidateText)
            : null;
          if (retryParsed) {
            parsed = retryParsed;
          }
        }
      } catch {
        // Keep the first valid response if retry times out
      }
    }

    return NextResponse.json(parsed);
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return NextResponse.json(
        {
          error: "TIMEOUT",
          message:
            "That took too long. Your message is safe—please check internet and try again.",
        },
        { status: 504 }
      );
    }
    console.error("Unexpected /api/check error:", err);
    return NextResponse.json(
      {
        error: "SERVER_ERROR",
        message: "Something went wrong while checking your message.",
      },
      { status: 500 }
    );
  }
}
