import React, { useEffect, useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import { HandoffResults } from "./components/HandoffResults";
import type { ClarificationEntry, HandoffResult } from "./types/handoff";
import { formatHandoffForClipboard } from "./utils/formatHandoff";

const EXAMPLE_NOTES =
  "Could Alex call the venue? Nobody volunteered. Jo agreed to draft the flyer. We still need someone to check the budget.";

const SESSION_STORAGE_KEY = "handoff_session_v1";

interface SavedSession {
  notesInput: string;
  originalNotes: string;
  clarifications: ClarificationEntry[];
  handoff: HandoffResult | null;
}

type FailedAction =
  | { type: "extract"; notes: string }
  | { type: "revise"; clarification: string };

function hasActionList(value: unknown): value is HandoffResult {
  if (!value || typeof value !== "object") return false;
  return "confirmedActions" in value && Array.isArray(value.confirmedActions)
    && "openItems" in value && Array.isArray(value.openItems);
}

async function readHandoff(response: Response): Promise<HandoffResult> {
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(result?.error || `Request failed with status ${response.status}.`);
  }
  if (!hasActionList(result)) {
    throw new Error("The service returned an incomplete handoff. Your notes are still here. Please retry.");
  }
  return result;
}

function loadSavedSession(): SavedSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedSession;
    if (typeof parsed !== "object" || parsed === null) return null;
    return { ...parsed, handoff: hasActionList(parsed.handoff) ? parsed.handoff : null };
  } catch {
    return null;
  }
}

export default function App() {
  const initialSession = useRef<SavedSession | null>(loadSavedSession());

  const [notesInput, setNotesInput] = useState<string>(
    initialSession.current?.notesInput ?? ""
  );
  const [originalNotes, setOriginalNotes] = useState<string>(
    initialSession.current?.originalNotes ?? ""
  );
  const [clarifications, setClarifications] = useState<ClarificationEntry[]>(
    initialSession.current?.clarifications ?? []
  );
  const [handoff, setHandoff] = useState<HandoffResult | null>(
    initialSession.current?.handoff ?? null
  );

  const [clarificationInput, setClarificationInput] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedAction, setLastFailedAction] = useState<FailedAction | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const notesRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    try {
      const session: SavedSession = {
        notesInput,
        originalNotes,
        clarifications,
        handoff,
      };
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } catch {
      // Ignore storage quota or private-mode restrictions
    }
  }, [notesInput, originalNotes, clarifications, handoff]);

  async function runExtraction(notesToExtract: string) {
    setIsLoading(true);
    setError(null);
    setLastFailedAction(null);

    try {
      const response = await fetch("/api/handoff/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: notesToExtract }),
      });

      const payload = await readHandoff(response);

      setOriginalNotes(notesToExtract);
      setClarifications([]);
      setClarificationInput("");
      setHandoff(payload);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not reach the server. Please retry.";
      setError(message);
      setLastFailedAction({ type: "extract", notes: notesToExtract });
    } finally {
      setIsLoading(false);
    }
  }

  async function runRevision(clarificationText: string) {
    if (!handoff) return;

    setIsLoading(true);
    setError(null);
    setLastFailedAction(null);

    try {
      const response = await fetch("/api/handoff/revise", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originalNotes,
          clarifications: clarifications.map((c) => c.text),
          currentHandoff: handoff,
          newClarification: clarificationText,
        }),
      });

      const payload = await readHandoff(response);

      const nextEntry: ClarificationEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        text: clarificationText.trim(),
      };

      setClarifications((prev) => [...prev, nextEntry]);
      setClarificationInput("");
      setHandoff(payload);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not apply update. Please retry.";
      setError(message);
      setLastFailedAction({ type: "revise", clarification: clarificationText });
    } finally {
      setIsLoading(false);
    }
  }

  function handleTryExample() {
    setNotesInput(EXAMPLE_NOTES);
    setError(null);
    setLastFailedAction(null);
    notesRef.current?.focus();
  }

  function handleCreateHandoff(e: React.FormEvent) {
    e.preventDefault();
    void runExtraction(notesInput);
  }

  function handleApplyUpdate(e: React.FormEvent) {
    e.preventDefault();
    void runRevision(clarificationInput);
  }

  function handleRetry() {
    if (!lastFailedAction) return;
    if (lastFailedAction.type === "extract") {
      void runExtraction(lastFailedAction.notes);
    } else {
      void runRevision(lastFailedAction.clarification);
    }
  }

  async function handleCopyHandoff() {
    if (!handoff) return;
    const text = formatHandoffForClipboard(handoff);
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error("Clipboard API unavailable");
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand("copy");
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      } catch {
        setError("Could not copy to clipboard in this browser context.");
      } finally {
        document.body.removeChild(textarea);
      }
    }
  }

  function handleStartAgain() {
    setHandoff(null);
    setOriginalNotes("");
    setClarifications([]);
    setClarificationInput("");
    setNotesInput("");
    setError(null);
    setLastFailedAction(null);
    setCopied(false);
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage restrictions
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#1A1917]">
      <header className="border-b border-[#E2DDD2] bg-[#FBF9F5]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              if (handoff) handleStartAgain();
            }}
            className="font-serif text-xl font-semibold tracking-tight text-[#1A1917] whitespace-nowrap shrink-0"
          >
            Handoff
          </a>
        </div>
      </header>

      <main className="flex-1">
        {handoff ? (
          <HandoffResults
            handoff={handoff}
            originalNotes={originalNotes}
            clarifications={clarifications}
            clarificationInput={clarificationInput}
            onClarificationInputChange={setClarificationInput}
            onApplyUpdate={handleApplyUpdate}
            onCopyHandoff={() => void handleCopyHandoff()}
            copied={copied}
            onStartAgain={handleStartAgain}
            isUpdating={isLoading}
            error={error}
            onRetry={handleRetry}
          />
        ) : (
          <div className="max-w-3xl mx-auto px-5 sm:px-8 py-12 sm:py-20">
            <h1 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight text-[#1A1917] leading-[1.15] [text-wrap:balance]">
              Turn messy meeting notes into a clear team handoff.
            </h1>
            <p className="mt-3.5 text-[15px] sm:text-base text-[#57534E] leading-relaxed max-w-2xl">
              Paste notes from your student project meeting. Handoff separates confirmed actions
              from open items with supporting quotes from your notes.
            </p>

            <form
              onSubmit={handleCreateHandoff}
              className="mt-8 bg-white border border-[#E2DDD2] rounded-xl p-6 sm:p-8"
            >
              <label
                htmlFor="meeting-notes"
                className="block text-sm font-medium text-[#1A1917]"
              >
                Meeting notes
              </label>
              <textarea
                ref={notesRef}
                id="meeting-notes"
                rows={7}
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                disabled={isLoading}
                placeholder="Paste raw notes, chat snippets, or bullet points from your meeting..."
                className="mt-2.5 w-full min-h-[200px] rounded-lg border border-[#D4CEC1] bg-[#FCFBF8] px-4 py-3 text-[15px] leading-relaxed text-[#1A1917] placeholder:text-[#8A847A] focus:border-[#24533B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#24533B]/15 disabled:opacity-60"
              />

              {error && (
                <div
                  role="alert"
                  className="mt-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#881C1C]"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-[#991B1B]" aria-hidden="true" />
                    <div className="flex-1 min-w-0">
                      <div className="font-medium">Could not create handoff</div>
                      <p className="mt-0.5 text-sm leading-relaxed break-words">{error}</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleRetry}
                      disabled={isLoading}
                      className="inline-flex items-center justify-center px-3.5 py-1.5 min-h-[36px] text-xs font-medium rounded-md border border-[#F5B5B5] bg-white text-[#881C1C] hover:bg-[#FEE2E2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleTryExample}
                  disabled={isLoading}
                  className="inline-flex items-center justify-center px-4 py-2.5 min-h-[42px] text-sm font-medium rounded-lg border border-[#D4CEC1] bg-white text-[#1A1917] hover:bg-[#F3EFE6] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#24533B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Try an example
                </button>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="inline-flex items-center justify-center px-5 py-2.5 min-h-[42px] text-sm font-medium rounded-lg bg-[#24533B] text-white hover:bg-[#1B402D] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#24533B] focus-visible:ring-offset-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isLoading ? "Creating handoff..." : "Create handoff"}
                </button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
