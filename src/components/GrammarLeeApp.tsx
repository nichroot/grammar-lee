"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Check,
  ClipboardPaste,
  Copy,
  History,
  Lock,
  Moon,
  RotateCcw,
  Share2,
  Sparkles,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import {
  TONE_OPTIONS,
  type CheckResult,
  type DraftItem,
  type Tone,
} from "@/lib/types";

const DRAFTS_KEY = "grammar-lee-drafts-v1";
const THEME_KEY = "grammar-lee-theme";
const FONT_SIZE_KEY = "grammar-lee-font-size";
const PIN_KEY = "grammar-lee-pin";
const MAX_DRAFTS = 20;

type FontScale = "normal" | "large";

export default function GrammarLeeApp() {
  const [input, setInput] = useState("");
  const [tone, setTone] = useState<Tone>("natural");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CheckResult | null>(null);

  const [copiedKey, setCopiedKey] = useState<"polished" | "check" | null>(null);
  const [isDark, setIsDark] = useState(false);
  const [fontScale, setFontScale] = useState<FontScale>("large");

  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [showDrafts, setShowDrafts] = useState(false);

  const [pin, setPin] = useState("");
  const [showPinModal, setShowPinModal] = useState(false);
  const [pinInput, setPinInput] = useState("");

  const resultRef = useRef<HTMLDivElement | null>(null);

  // Register service worker for PWA install + offline shell
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Ignore registration errors in dev
      });
    }
  }, []);

  // Load saved preferences, drafts, PIN, and any Android Share Target text
  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));

    try {
      const savedScale = localStorage.getItem(FONT_SIZE_KEY);
      if (savedScale === "normal" || savedScale === "large") {
        setFontScale(savedScale);
      }
      const savedDrafts = localStorage.getItem(DRAFTS_KEY);
      if (savedDrafts) {
        setDrafts(JSON.parse(savedDrafts) as DraftItem[]);
      }
      const savedPin = localStorage.getItem(PIN_KEY);
      if (savedPin) {
        setPin(savedPin);
      }
    } catch {
      // Ignore storage errors
    }

    // Handle shared text from Android share sheet (Web Share Target)
    const params = new URLSearchParams(window.location.search);
    const sharedText = params.get("text") || params.get("title") || "";
    if (sharedText.trim()) {
      setInput(sharedText.trim());
    }
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    document.documentElement.classList.toggle("dark", nextDark);
    try {
      localStorage.setItem(THEME_KEY, nextDark ? "dark" : "light");
    } catch {
      // ignore
    }
  };

  const toggleFontScale = () => {
    const next: FontScale = fontScale === "large" ? "normal" : "large";
    setFontScale(next);
    try {
      localStorage.setItem(FONT_SIZE_KEY, next);
    } catch {
      // ignore
    }
  };

  const saveDraft = (
    draftInput: string,
    draftTone: Tone,
    draftResult: CheckResult
  ) => {
    const newItem: DraftItem = {
      id: `${Date.now()}`,
      input: draftInput,
      tone: draftTone,
      outputMode: "auto",
      result: draftResult,
      updatedAt: Date.now(),
    };
    const nextDrafts = [
      newItem,
      ...drafts.filter((d) => d.input !== draftInput),
    ].slice(0, MAX_DRAFTS);
    setDrafts(nextDrafts);
    try {
      localStorage.setItem(DRAFTS_KEY, JSON.stringify(nextDrafts));
    } catch {
      // ignore
    }
  };

  const deleteDraft = (id: string) => {
    const next = drafts.filter((d) => d.id !== id);
    setDrafts(next);
    try {
      localStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const runCheck = async (overridePin?: string) => {
    const trimmed = input.trim();
    if (!trimmed) {
      setError("Type or paste your message first.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      const activePin = overridePin ?? pin;
      if (activePin) {
        headers["x-app-pin"] = activePin;
      }

      const res = await fetch("/api/check", {
        method: "POST",
        headers,
        body: JSON.stringify({
          text: trimmed,
          tone,
          outputMode: "auto",
        }),
      });

      const data = await res.json();

      if (res.status === 401 && data?.error === "PIN_REQUIRED") {
        setShowPinModal(true);
        setLoading(false);
        return;
      }

      if (!res.ok) {
        setError(data?.message || "Could not check right now. Please try again.");
        setLoading(false);
        return;
      }

      const parsed = data as CheckResult;
      setResult(parsed);
      saveDraft(trimmed, tone, parsed);

      // Scroll result smoothly into view on phone
      setTimeout(() => {
        resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    } catch {
      setError("No connection. Check internet and try again.");
    } finally {
      setLoading(false);
    }
  };

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pinInput.trim();
    if (!cleaned) return;
    setPin(cleaned);
    try {
      localStorage.setItem(PIN_KEY, cleaned);
    } catch {
      // ignore
    }
    setShowPinModal(false);
    setPinInput("");
    runCheck(cleaned);
  };

  const handlePaste = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        setInput(clip);
        setError(null);
      }
    } catch {
      setError("Tap and hold inside the box to paste.");
    }
  };

  const handleCopy = async (text: string, which: "polished" | "check") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(which);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setError("Could not copy automatically. Please select and copy the text.");
    }
  };

  const handleShare = async (text: string, which: "polished" | "check") => {
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch {
        // User cancelled share sheet
        return;
      }
    }
    await handleCopy(text, which);
  };

  const handleClear = () => {
    setInput("");
    setResult(null);
    setError(null);
  };

  const textSizeClass = fontScale === "large" ? "text-[18px]" : "text-[15px]";

  const formatLangLabel = (lang: "en" | "ml") =>
    lang === "ml" ? "മലയാളം" : "English";

  return (
    <div className="min-h-dvh pb-14" style={{ backgroundColor: "var(--bg)" }}>
      {/* Top Bar */}
      <header
        className="sticky top-0 z-20 border-b backdrop-blur-md nothing-dots"
        style={{
          borderColor: "var(--border)",
          backgroundColor: isDark
            ? "rgba(12, 12, 12, 0.88)"
            : "rgba(245, 245, 243, 0.88)",
        }}
      >
        <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: "var(--accent)" }}
            />
            <span className="text-lg font-bold tracking-tight">
              grammar<span style={{ color: "var(--accent)" }}>·</span>lee
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleFontScale}
              aria-label="Toggle text size"
              title="Change text size"
              className="flex h-10 items-center justify-center rounded-full border px-3 text-sm font-semibold transition active:scale-95"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--surface)",
                color: "var(--text)",
              }}
            >
              {fontScale === "large" ? "A-" : "A+"}
            </button>
            <button
              type="button"
              onClick={() => setShowDrafts(true)}
              aria-label="Saved drafts"
              title="Saved drafts"
              className="relative flex h-10 w-10 items-center justify-center rounded-full border transition active:scale-95"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--surface)",
                color: "var(--text)",
              }}
            >
              <History className="h-4.5 w-4.5" />
              {drafts.length > 0 && (
                <span
                  className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: "var(--accent)" }}
                />
              )}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle dark mode"
              title="Light / Dark mode"
              className="flex h-10 w-10 items-center justify-center rounded-full border transition active:scale-95"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--surface)",
                color: "var(--text)",
              }}
            >
              {isDark ? (
                <Sun className="h-4.5 w-4.5" />
              ) : (
                <Moon className="h-4.5 w-4.5" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-4 px-4 pt-4">
        {/* Input Card */}
        <section
          className="rounded-3xl border p-4 shadow-sm"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--surface)",
          }}
        >
          <div className="mb-2 flex items-center justify-between">
            <span
              className="text-xs font-medium uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Your draft (English / മലയാളം / Manglish)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePaste}
                className="flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold transition active:scale-95"
                style={{
                  backgroundColor: "var(--surface-muted)",
                  color: "var(--text)",
                }}
              >
                <ClipboardPaste className="h-3.5 w-3.5" />
                Paste
              </button>
              {input && (
                <button
                  type="button"
                  onClick={handleClear}
                  aria-label="Clear text"
                  className="flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold transition active:scale-95"
                  style={{
                    backgroundColor: "var(--surface-muted)",
                    color: "var(--text-muted)",
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}
            </div>
          </div>

          <textarea
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Type or speak your message here…"
            rows={5}
            className={`font-readable w-full resize-none bg-transparent outline-none placeholder:opacity-50 ${textSizeClass}`}
            style={{ color: "var(--text)" }}
          />

          <div
            className="mt-2 flex items-center justify-between border-t pt-3 text-xs"
            style={{
              borderColor: "var(--border)",
              color: "var(--text-muted)",
            }}
          >
            <span>Tip: Use your phone mic to dictate.</span>
            <span>{input.length} chars</span>
          </div>
        </section>

        {/* Tone Selector */}
        <section className="space-y-2">
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
            {TONE_OPTIONS.map((opt) => {
              const active = tone === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTone(opt.id)}
                  className="shrink-0 rounded-full border px-4 py-2.5 text-sm font-semibold transition active:scale-95"
                  style={
                    active
                      ? {
                          backgroundColor: "var(--chip-active-bg)",
                          color: "var(--chip-active-text)",
                          borderColor: "var(--chip-active-bg)",
                        }
                      : {
                          backgroundColor: "var(--surface)",
                          color: "var(--text)",
                          borderColor: "var(--border)",
                        }
                  }
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Primary Action Button */}
        <button
          type="button"
          onClick={() => runCheck()}
          disabled={loading || !input.trim()}
          className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl text-base font-bold transition active:scale-[0.98] disabled:opacity-50"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-text)",
          }}
        >
          <Sparkles className={`h-5 w-5 ${loading ? "animate-pulse" : ""}`} />
          {loading ? "Checking & translating…" : "Check & Double-Check"}
        </button>

        {error && (
          <div
            className="rounded-2xl border px-4 py-3 text-sm font-medium"
            style={{
              borderColor: "var(--accent)",
              backgroundColor: "var(--accent-soft)",
              color: "var(--text)",
            }}
          >
            {error}
          </div>
        )}

        {/* Result Section */}
        {result && (
          <div ref={resultRef} className="space-y-4 pt-2">
            {/* Polished Message Card */}
            <section
              className="rounded-3xl border p-4 shadow-sm"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--surface)",
              }}
            >
              <div className="mb-2 flex items-center justify-between">
                <span
                  className="text-xs font-bold uppercase tracking-wider"
                  style={{ color: "var(--accent)" }}
                >
                  Ready to send · {formatLangLabel(result.polishedLanguage)}
                </span>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                  style={{
                    backgroundColor: "var(--surface-muted)",
                    color: "var(--text-muted)",
                  }}
                >
                  {TONE_OPTIONS.find((t) => t.id === tone)?.label}
                </span>
              </div>

              <p
                className={`font-readable whitespace-pre-wrap ${textSizeClass}`}
                style={{ color: "var(--text)" }}
              >
                {result.polishedText}
              </p>

              {result.toneNote && (
                <p
                  className="mt-3 text-xs font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  ✓ {result.toneNote}
                </p>
              )}

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleCopy(result.polishedText, "polished")}
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border text-sm font-bold transition active:scale-95"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--surface-muted)",
                    color: "var(--text)",
                  }}
                >
                  {copiedKey === "polished" ? (
                    <>
                      <Check className="h-4 w-4" style={{ color: "var(--accent)" }} />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Copy
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleShare(result.polishedText, "polished")}
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl text-sm font-bold transition active:scale-95"
                  style={{
                    backgroundColor: "var(--chip-active-bg)",
                    color: "var(--chip-active-text)",
                  }}
                >
                  <Share2 className="h-4 w-4" />
                  Share
                </button>
              </div>
            </section>

            {/* Double-Check Translation Card */}
            <section
              className="rounded-3xl border p-4"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--surface-muted)",
              }}
            >
              <div className="mb-2 flex items-center justify-between">
                <span
                  className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  Meaning check ·{" "}
                  {formatLangLabel(result.checkTranslationLanguage)}
                </span>
              </div>
              <p
                className={`font-readable whitespace-pre-wrap ${textSizeClass}`}
                style={{ color: "var(--text)" }}
              >
                {result.checkTranslation}
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleCopy(result.checkTranslation, "check")}
                  className="flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border text-sm font-bold transition active:scale-95"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--surface)",
                    color: "var(--text)",
                  }}
                >
                  {copiedKey === "check" ? (
                    <>
                      <Check className="h-4 w-4" style={{ color: "var(--accent)" }} />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Copy
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleShare(result.checkTranslation, "check")}
                  className="flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border text-sm font-bold transition active:scale-95"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--surface)",
                    color: "var(--text)",
                  }}
                >
                  <Share2 className="h-4 w-4" />
                  Share
                </button>
              </div>
            </section>

            {/* What Changed */}
            {result.changes && result.changes.length > 0 && (
              <section
                className="rounded-3xl border p-4"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--surface)",
                }}
              >
                <h2
                  className="mb-2 text-xs font-bold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  What improved
                </h2>
                <ul className="space-y-1.5 text-sm" style={{ color: "var(--text)" }}>
                  {result.changes.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span
                        className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: "var(--accent)" }}
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </main>

      {/* Footer Branding */}
      <footer className="mx-auto max-w-xl px-4 pt-10 text-center">
        <p
          className="text-xs tracking-wide"
          style={{ color: "var(--text-muted)" }}
        >
          made by{" "}
          <span className="font-semibold" style={{ color: "var(--text)" }}>
            nichroot
          </span>
        </p>
      </footer>

      {/* Saved Drafts Drawer */}
      {showDrafts && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center"
          onClick={() => setShowDrafts(false)}
        >
          <div
            className="max-h-[82dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border p-5 sm:rounded-3xl"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--surface)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold">Saved drafts on this phone</h2>
              <button
                type="button"
                onClick={() => setShowDrafts(false)}
                aria-label="Close drafts"
                className="flex h-9 w-9 items-center justify-center rounded-full"
                style={{ backgroundColor: "var(--surface-muted)" }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {drafts.length === 0 ? (
              <p
                className="py-8 text-center text-sm"
                style={{ color: "var(--text-muted)" }}
              >
                No saved drafts yet. Checked messages will appear here
                automatically.
              </p>
            ) : (
              <div className="space-y-2.5">
                {drafts.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-start justify-between gap-2 rounded-2xl border p-3.5"
                    style={{
                      borderColor: "var(--border)",
                      backgroundColor: "var(--bg)",
                    }}
                  >
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      onClick={() => {
                        setInput(d.input);
                        setTone(d.tone);
                        setResult(d.result);
                        setShowDrafts(false);
                      }}
                    >
                      <p className="font-readable line-clamp-2 text-sm font-medium">
                        {d.result.polishedText}
                      </p>
                      <p
                        className="mt-1 text-[11px]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {new Date(d.updatedAt).toLocaleDateString(undefined, {
                          day: "numeric",
                          month: "short",
                        })}{" "}
                        · {TONE_OPTIONS.find((t) => t.id === d.tone)?.label}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDraft(d.id)}
                      aria-label="Delete draft"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Optional Family PIN Modal */}
      {showPinModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
          <form
            onSubmit={handlePinSubmit}
            className="w-full max-w-sm rounded-3xl border p-6 shadow-lg"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--surface)",
            }}
          >
            <div className="mb-3 flex items-center gap-2">
              <Lock className="h-5 w-5" style={{ color: "var(--accent)" }} />
              <h2 className="text-lg font-bold">Enter family PIN</h2>
            </div>
            <p className="mb-4 text-sm" style={{ color: "var(--text-muted)" }}>
              This keeps your writing helper private. You only need to enter it
              once on this phone.
            </p>
            <input
              type="password"
              inputMode="numeric"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="PIN"
              autoFocus
              className="mb-4 w-full rounded-2xl border px-4 py-3 text-base outline-none"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--bg)",
                color: "var(--text)",
              }}
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowPinModal(false)}
                className="flex-1 rounded-2xl border py-3 text-sm font-semibold"
                style={{ borderColor: "var(--border)" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 rounded-2xl py-3 text-sm font-bold"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-text)",
                }}
              >
                Unlock
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
