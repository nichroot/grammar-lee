"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Bookmark,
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
  Undo2,
  X,
} from "lucide-react";
import { APP_CONFIG } from "@/lib/config";
import {
  MAX_INPUT_CHARS,
  TONE_OPTIONS,
  type ActiveSession,
  type CheckResult,
  type DraftItem,
  type Tone,
} from "@/lib/types";

const DRAFTS_KEY = "grammar-lee-drafts-v1";
const SESSION_KEY = "grammar-lee-active-session-v1";
const THEME_KEY = "grammar-lee-theme";
const FONT_SIZE_KEY = "grammar-lee-font-size";
const PIN_KEY = "grammar-lee-pin";
const MAX_DRAFTS = 40;

type FontScale = "normal" | "large";

type ClearedSnapshot = {
  input: string;
  tone: Tone;
  result: CheckResult | null;
};

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function fallbackCopy(text: string): boolean {
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-9999px";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export default function GrammarLeeApp() {
  const [hydrated, setHydrated] = useState(false);
  const [input, setInput] = useState("");
  const [tone, setTone] = useState<Tone>("natural");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [resultTone, setResultTone] = useState<Tone>("natural");

  const [saveStatus, setSaveStatus] = useState<"idle" | "saved" | "error">("idle");
  const [savedFlash, setSavedFlash] = useState(false);
  const [copiedKey, setCopiedKey] = useState<"polished" | "check" | null>(null);
  const [isDark, setIsDark] = useState(false);
  const [fontScale, setFontScale] = useState<FontScale>("large");

  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [showDrafts, setShowDrafts] = useState(false);

  const [undoSnapshot, setUndoSnapshot] = useState<ClearedSnapshot | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [pin, setPin] = useState("");
  const [showPinModal, setShowPinModal] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);

  const resultRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const latestStateRef = useRef({
    input: "",
    tone: "natural" as Tone,
    result: null as CheckResult | null,
    resultTone: "natural" as Tone,
  });

  // Always keep a ref with the latest state for synchronous pagehide/visibility saves
  useEffect(() => {
    latestStateRef.current = { input, tone, result, resultTone };
  }, [input, tone, result, resultTone]);

  const persistActiveSession = useCallback(
    (
      nextInput: string,
      nextTone: Tone,
      nextResult: CheckResult | null,
      nextResultTone?: Tone
    ) => {
      if (!nextInput.trim() && !nextResult) {
        try {
          localStorage.removeItem(SESSION_KEY);
          setSaveStatus("idle");
        } catch {
          setSaveStatus("error");
        }
        return;
      }

      const payload: ActiveSession = {
        input: nextInput,
        tone: nextTone,
        result: nextResult,
        resultTone: nextResultTone ?? nextTone,
        updatedAt: Date.now(),
      };
      const ok = writeJson(SESSION_KEY, payload);
      setSaveStatus(ok ? "saved" : "error");
    },
    []
  );

  const upsertDraft = useCallback(
    (
      draftInput: string,
      draftTone: Tone,
      draftResult: CheckResult | null
    ) => {
      const cleaned = draftInput.trim();
      if (!cleaned) return;

      setDrafts((prev) => {
        const existing = prev.find((d) => d.input.trim() === cleaned);
        // Never overwrite a checked draft with an unchecked snapshot
        const resolvedResult = draftResult ?? existing?.result ?? null;
        const newItem: DraftItem = {
          id: existing?.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          input: draftInput,
          tone: draftTone,
          outputMode: "auto",
          result: resolvedResult,
          updatedAt: Date.now(),
        };
        const next = [
          newItem,
          ...prev.filter((d) => d.input.trim() !== cleaned),
        ].slice(0, MAX_DRAFTS);
        writeJson(DRAFTS_KEY, next);
        return next;
      });
    },
    []
  );

  // Register service worker for PWA install + offline shell
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  // Load saved preferences, history, active unsent session, PIN, and Share Target text
  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));

    try {
      const savedScale = localStorage.getItem(FONT_SIZE_KEY);
      if (savedScale === "normal" || savedScale === "large") {
        setFontScale(savedScale);
      }
      const savedPin = localStorage.getItem(PIN_KEY);
      if (savedPin) {
        setPin(savedPin);
      }
    } catch {}

    const savedDrafts = readJson<DraftItem[]>(DRAFTS_KEY);
    if (Array.isArray(savedDrafts)) {
      setDrafts(savedDrafts);
    }

    const savedSession = readJson<ActiveSession>(SESSION_KEY);
    const params = new URLSearchParams(window.location.search);
    const sharedText = (params.get("text") || params.get("title") || "").trim();

    if (sharedText) {
      // Preserve any existing unsent draft into history before loading shared text
      if (savedSession?.input?.trim() && savedSession.input.trim() !== sharedText) {
        const archive: DraftItem = {
          id: `${Date.now()}-prev`,
          input: savedSession.input,
          tone: savedSession.tone,
          outputMode: "auto",
          result: savedSession.result,
          updatedAt: savedSession.updatedAt || Date.now(),
        };
        setDrafts((prev) => {
          const next = [
            archive,
            ...prev.filter((d) => d.input.trim() !== archive.input.trim()),
          ].slice(0, MAX_DRAFTS);
          writeJson(DRAFTS_KEY, next);
          return next;
        });
      }
      setInput(sharedText);
      if (savedSession?.tone) setTone(savedSession.tone);
      setResult(null);
      // Clean ?text= from URL so a later refresh won't overwrite newer edits
      window.history.replaceState({}, "", window.location.pathname);
    } else if (savedSession) {
      if (typeof savedSession.input === "string") setInput(savedSession.input);
      if (savedSession.tone) setTone(savedSession.tone);
      if (savedSession.result) {
        setResult(savedSession.result);
        setResultTone(savedSession.resultTone ?? savedSession.tone ?? "natural");
      }
      if (savedSession.input?.trim()) setSaveStatus("saved");
    }

    setHydrated(true);
  }, []);

  // Autosave active typing session immediately on changes (prevents loss on refresh / tab kill)
  useEffect(() => {
    if (!hydrated) return;
    const timer = setTimeout(() => {
      persistActiveSession(input, tone, result, resultTone);
    }, 150);
    return () => clearTimeout(timer);
  }, [hydrated, input, tone, result, resultTone, persistActiveSession]);

  // Also save synchronously when switching apps, hiding tab, or closing/refreshing on Android
  useEffect(() => {
    if (!hydrated) return;
    const flushNow = () => {
      const {
        input: curInput,
        tone: curTone,
        result: curResult,
        resultTone: curResultTone,
      } = latestStateRef.current;
      persistActiveSession(curInput, curTone, curResult, curResultTone);
      // Also snapshot substantial unchecked drafts into History when leaving the app
      if (curInput.trim().length >= 12) {
        upsertDraft(curInput, curTone, curResult);
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushNow();
    };

    window.addEventListener("pagehide", flushNow);
    window.addEventListener("beforeunload", flushNow);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.removeEventListener("pagehide", flushNow);
      window.removeEventListener("beforeunload", flushNow);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [hydrated, persistActiveSession, upsertDraft]);

  // Auto-grow textarea comfortably as he types longer Facebook posts
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = Math.min(Math.max(el.scrollHeight, 140), 360);
    el.style.height = `${nextHeight}px`;
  }, [input, fontScale]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (savedFlashTimerRef.current) clearTimeout(savedFlashTimerRef.current);
    };
  }, []);

  // Close drawers/modals on Escape key
  useEffect(() => {
    if (!showDrafts && !showPinModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowDrafts(false);
        setShowPinModal(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showDrafts, showPinModal]);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    document.documentElement.classList.toggle("dark", nextDark);
    try {
      localStorage.setItem(THEME_KEY, nextDark ? "dark" : "light");
    } catch {}
    // Keep Android browser/status bar color in sync with chosen theme
    const metas = document.querySelectorAll('meta[name="theme-color"]');
    metas.forEach((meta) => {
      meta.setAttribute("content", nextDark ? "#0c0c0c" : "#f5f5f3");
    });
  };

  const toggleFontScale = () => {
    const next: FontScale = fontScale === "large" ? "normal" : "large";
    setFontScale(next);
    try {
      localStorage.setItem(FONT_SIZE_KEY, next);
    } catch {}
  };

  const deleteDraft = (id: string) => {
    setDrafts((prev) => {
      const next = prev.filter((d) => d.id !== id);
      writeJson(DRAFTS_KEY, next);
      return next;
    });
  };

  const handleSaveDraftManually = () => {
    if (!input.trim()) return;
    upsertDraft(input, tone, result);
    persistActiveSession(input, tone, result, resultTone);
    setSaveStatus("saved");
    setSavedFlash(true);
    if (savedFlashTimerRef.current) clearTimeout(savedFlashTimerRef.current);
    savedFlashTimerRef.current = setTimeout(() => setSavedFlash(false), 1600);
  };

  const isOverLimit = input.trim().length > MAX_INPUT_CHARS;

  const runCheck = async (overridePin?: string) => {
    if (loading) return;
    const trimmed = input.trim();
    if (!trimmed) {
      setError("Type or paste your message first.");
      return;
    }
    if (trimmed.length > MAX_INPUT_CHARS) {
      setError(
        `Please keep it under ${MAX_INPUT_CHARS} characters (currently ${trimmed.length}).`
      );
      return;
    }

    // Save draft into history BEFORE making the network call so even offline/errors never lose it
    upsertDraft(input, tone, result);
    persistActiveSession(input, tone, result, resultTone);

    const requestTone = tone;
    const usedPin = overridePin ?? pin;
    setLoading(true);
    setError(null);

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (usedPin) {
        headers["x-app-pin"] = usedPin;
      }

      const res = await fetch("/api/check", {
        method: "POST",
        headers,
        body: JSON.stringify({
          text: trimmed,
          tone: requestTone,
          outputMode: "auto",
        }),
      });

      let data: Partial<CheckResult> & { error?: string; message?: string } = {};
      try {
        data = await res.json();
      } catch {
        // Non-JSON response
      }

      if (res.status === 401 && data?.error === "PIN_REQUIRED") {
        if (usedPin) {
          setPin("");
          try {
            localStorage.removeItem(PIN_KEY);
          } catch {}
          setPinError(data?.message || "Wrong PIN. Please try again.");
        } else {
          setPinError(null);
        }
        setShowPinModal(true);
        setLoading(false);
        return;
      }

      // Only persist PIN once the server actually accepts it
      if (overridePin) {
        setPin(overridePin);
        setPinError(null);
        try {
          localStorage.setItem(PIN_KEY, overridePin);
        } catch {}
      }

      if (!res.ok) {
        setError(
          data?.message ||
            "Could not check right now. Your draft is saved safely on this phone."
        );
        setLoading(false);
        return;
      }

      const parsed = data as CheckResult;
      setResult(parsed);
      setResultTone(requestTone);
      upsertDraft(input, requestTone, parsed);
      persistActiveSession(input, requestTone, parsed, requestTone);

      setTimeout(() => {
        resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    } catch {
      setError(
        "No connection. Your draft is saved safely—try again when online."
      );
    } finally {
      setLoading(false);
    }
  };

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pinInput.trim();
    if (!cleaned) {
      setPinError("Please enter the PIN.");
      return;
    }
    setPinError(null);
    setShowPinModal(false);
    setPinInput("");
    runCheck(cleaned);
  };

  const handlePaste = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        if (input.trim() && input.trim() !== clip.trim()) {
          upsertDraft(input, tone, result);
        }
        setInput(clip);
        setResult(null);
        setError(null);
      }
    } catch {
      setError("Tap and hold inside the box to paste.");
    }
  };

  const handleCopy = async (text: string, which: "polished" | "check") => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      ok = fallbackCopy(text);
    }

    if (ok) {
      setCopiedKey(which);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedKey(null), 1800);
    } else {
      setError("Could not copy automatically. Please select and copy the text.");
    }
  };

  const handleShare = async (text: string, which: "polished" | "check") => {
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
      }
    }
    await handleCopy(text, which);
  };

  const handleClear = () => {
    if (!input.trim() && !result) return;

    // Archive non-empty text into history AND offer a 6-second Undo toast
    if (input.trim()) {
      upsertDraft(input, tone, result);
    }

    setUndoSnapshot({ input, tone, result });
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    undoTimerRef.current = setTimeout(() => {
      setUndoSnapshot(null);
    }, 6000);

    setInput("");
    setResult(null);
    setCopiedKey(null);
    setError(null);
    persistActiveSession("", tone, null, tone);
  };

  const handleUndoClear = () => {
    if (!undoSnapshot) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setInput(undoSnapshot.input);
    setTone(undoSnapshot.tone);
    setResult(undoSnapshot.result);
    setResultTone(undoSnapshot.tone);
    persistActiveSession(
      undoSnapshot.input,
      undoSnapshot.tone,
      undoSnapshot.result,
      undoSnapshot.tone
    );
    setUndoSnapshot(null);
  };

  const handleRestoreDraft = (draft: DraftItem) => {
    // Protect any unsent text currently in the editor before switching drafts
    if (input.trim() && input.trim() !== draft.input.trim()) {
      upsertDraft(input, tone, result);
    }
    setInput(draft.input);
    setTone(draft.tone);
    setResult(draft.result);
    setResultTone(draft.tone);
    setCopiedKey(null);
    setError(null);
    persistActiveSession(draft.input, draft.tone, draft.result, draft.tone);
    setShowDrafts(false);
  };

  const textSizeClass = fontScale === "large" ? "text-[18px]" : "text-[16px]";

  const formatLangLabel = (lang: "en" | "ml") =>
    lang === APP_CONFIG.secondaryLanguage.code
      ? APP_CONFIG.secondaryLanguage.nativeLabel
      : APP_CONFIG.primaryLanguage.nativeLabel;

  return (
    <div
      className="min-h-dvh pb-[max(4rem,env(safe-area-inset-bottom))]"
      style={{ backgroundColor: "var(--bg)" }}
    >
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
              title="Saved drafts on this phone"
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
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span
              className="text-xs font-medium uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Your draft
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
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
                <>
                  <button
                    type="button"
                    onClick={handleSaveDraftManually}
                    aria-label="Save draft to history"
                    title="Save to history"
                    className="flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold transition active:scale-95"
                    style={{
                      backgroundColor: "var(--surface-muted)",
                      color: "var(--text)",
                    }}
                  >
                    {savedFlash ? (
                      <>
                        <Check
                          className="h-3.5 w-3.5"
                          style={{ color: "var(--accent)" }}
                        />
                        Saved!
                      </>
                    ) : (
                      <>
                        <Bookmark className="h-3.5 w-3.5" />
                        Save
                      </>
                    )}
                  </button>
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
                </>
              )}
            </div>
          </div>

          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (error) setError(null);
            }}
            placeholder={APP_CONFIG.placeholder}
            rows={5}
            className={`font-readable w-full resize-none overflow-y-auto bg-transparent outline-none placeholder:opacity-50 ${textSizeClass}`}
            style={{ color: "var(--text)", minHeight: "140px" }}
          />

          <div
            className="mt-2 flex items-center justify-between border-t pt-3 text-xs"
            style={{
              borderColor: "var(--border)",
              color: "var(--text-muted)",
            }}
          >
            <span>
              {saveStatus === "error"
                ? "Could not save draft on device"
                : input.trim()
                  ? "✓ Auto-saved on this phone"
                  : "Tip: Use your phone mic to dictate."}
            </span>
            <span
              className="tabular-nums font-medium"
              style={isOverLimit ? { color: "var(--accent)" } : undefined}
            >
              {input.length}
              {input.length > MAX_INPUT_CHARS * 0.8
                ? ` / ${MAX_INPUT_CHARS}`
                : " chars"}
            </span>
          </div>
        </section>

        {/* Undo banner after Clear */}
        {undoSnapshot && (
          <div
            className="flex items-center justify-between rounded-2xl border px-4 py-3 text-sm"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--surface)",
              color: "var(--text)",
            }}
          >
            <span>Draft cleared (also saved in History).</span>
            <button
              type="button"
              onClick={handleUndoClear}
              className="flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold transition active:scale-95"
              style={{
                backgroundColor: "var(--chip-active-bg)",
                color: "var(--chip-active-text)",
              }}
            >
              <Undo2 className="h-3.5 w-3.5" />
              Undo
            </button>
          </div>
        )}

        {/* Tone Selector — wraps cleanly so all 5 styles are visible without swiping */}
        <section>
          <div className="flex flex-wrap gap-2">
            {TONE_OPTIONS.map((opt) => {
              const active = tone === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTone(opt.id)}
                  className="rounded-full border px-4 py-2 text-sm font-semibold transition active:scale-95"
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
          disabled={loading || !input.trim() || isOverLimit}
          aria-busy={loading}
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
          <div ref={resultRef} className="scroll-mt-20 space-y-4 pt-2">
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
                  {TONE_OPTIONS.find((t) => t.id === resultTone)?.label}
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
                      <Check
                        className="h-4 w-4"
                        style={{ color: "var(--accent)" }}
                      />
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
                      <Check
                        className="h-4 w-4"
                        style={{ color: "var(--accent)" }}
                      />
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
                <ul
                  className="space-y-1.5 text-sm"
                  style={{ color: "var(--text)" }}
                >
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
              <h2 className="text-base font-bold">
                Saved drafts{drafts.length > 0 ? ` (${drafts.length})` : ""}
              </h2>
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
                No saved drafts yet. Anything you check, clear, or save will
                appear here automatically.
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
                      onClick={() => handleRestoreDraft(d)}
                    >
                      <p className="font-readable line-clamp-2 text-sm font-medium">
                        {d.result?.polishedText ?? d.input}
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
                        {!d.result ? " · Unchecked draft" : ""}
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
              autoComplete="one-time-code"
              value={pinInput}
              onChange={(e) => {
                setPinInput(e.target.value);
                if (pinError) setPinError(null);
              }}
              placeholder="PIN"
              autoFocus
              className="mb-3 w-full rounded-2xl border px-4 py-3 text-base outline-none"
              style={{
                borderColor: pinError ? "var(--accent)" : "var(--border)",
                backgroundColor: "var(--bg)",
                color: "var(--text)",
              }}
            />
            {pinError && (
              <p
                className="mb-3 text-xs font-medium"
                style={{ color: "var(--accent)" }}
              >
                {pinError}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowPinModal(false);
                  setPinError(null);
                }}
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
