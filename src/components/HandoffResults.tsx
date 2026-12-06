import React from "react";
import { AlertCircle, Check, Copy, RotateCcw } from "lucide-react";
import type { ClarificationEntry, HandoffActionItem, HandoffResult } from "../types/handoff";
import { formatQuoteText } from "../utils/formatHandoff";

interface HandoffResultsProps {
  handoff: HandoffResult;
  originalNotes: string;
  clarifications: ClarificationEntry[];
  clarificationInput: string;
  onClarificationInputChange: (value: string) => void;
  onApplyUpdate: (e: React.FormEvent) => void;
  onCopyHandoff: () => void;
  copied: boolean;
  onStartAgain: () => void;
  isUpdating: boolean;
  error: string | null;
  onRetry: () => void;
}

function ActionItemRow({ item }: { item: HandoffActionItem }) {
  const isOwnerMissing =
    item.owner.toLowerCase() === "unclaimed" || item.owner.toLowerCase() === "not stated";
  const isDueMissing = item.due.toLowerCase() === "not stated";

  return (
    <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-5 items-start">
      <div>
        <div className="text-xs font-medium text-[#6B665E]">Task</div>
        <h3 className="mt-1 text-[15px] sm:text-base font-semibold text-[#1A1917] leading-snug">
          {item.task}
        </h3>

        <dl className="mt-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-xs font-medium text-[#6B665E]">Owner</dt>
            <dd
              className={`mt-0.5 font-medium ${
                isOwnerMissing ? "text-[#57534E]" : "text-[#1A1917]"
              }`}
            >
              {item.owner}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#6B665E]">Due</dt>
            <dd
              className={`mt-0.5 ${
                isDueMissing ? "text-[#57534E]" : "text-[#1A1917] font-medium"
              }`}
            >
              {item.due}
            </dd>
          </div>
        </dl>
      </div>

      <div className="bg-[#FAF8F3] border border-[#E5DFD2] rounded-lg px-4 py-3">
        <div className="text-xs font-medium text-[#6B665E]">Evidence</div>
        {item.evidence.length > 0 ? (
          <div className="mt-1.5 space-y-2">
            {item.evidence.map((quote, idx) => (
              <p
                key={`${idx}-${quote.slice(0, 24)}`}
                className="text-sm text-[#3A3733] leading-relaxed italic"
              >
                {formatQuoteText(quote)}
              </p>
            ))}
          </div>
        ) : (
          <p className="mt-1.5 text-sm text-[#6B665E] italic">No supporting quote recorded.</p>
        )}
      </div>
    </div>
  );
}

export function HandoffResults({
  handoff,
  originalNotes,
  clarifications,
  clarificationInput,
  onClarificationInputChange,
  onApplyUpdate,
  onCopyHandoff,
  copied,
  onStartAgain,
  isUpdating,
  error,
  onRetry,
}: HandoffResultsProps) {
  const confirmedCount = handoff.confirmedActions.length;
  const openCount = handoff.openItems.length;

  return (
    <div className="max-w-6xl mx-auto px-5 sm:px-8 py-8 sm:py-12">
      <div className="flex flex-wrap items-baseline justify-between gap-4 pb-6 border-b border-[#E2DDD2]">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-[#1A1917] [text-wrap:balance]">
            Meeting handoff
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-[#57534E] tabular-nums">
            <span>
              {confirmedCount} confirmed {confirmedCount === 1 ? "action" : "actions"}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {openCount} open {openCount === 1 ? "item" : "items"}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onCopyHandoff}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-medium rounded-lg border border-[#D4CEC1] bg-white text-[#1A1917] hover:bg-[#F3EFE6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#24533B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-[#24533B]" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-[#57534E]" aria-hidden="true" />
                <span>Copy handoff</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onStartAgain}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-medium rounded-lg border border-[#D4CEC1] bg-white text-[#57534E] hover:text-[#1A1917] hover:bg-[#F3EFE6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#24533B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Start again</span>
          </button>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-8 items-start">
        <div className="space-y-8">
          {handoff.assistantMessage && (
            <div className="bg-[#F4F1EA] border border-[#DDD7C9] rounded-xl p-5">
              <div className="text-xs font-medium text-[#57534E]">Note from Handoff</div>
              <p className="mt-1.5 text-[15px] text-[#1A1917] leading-relaxed">
                {handoff.assistantMessage}
              </p>
            </div>
          )}

          {handoff.changeNote && (
            <div
              role="status"
              className="bg-[#EDF3EE] border border-[#C4D7C9] rounded-xl p-4 sm:p-5"
            >
              <div className="text-xs font-semibold text-[#1B402D]">Change note</div>
              <p className="mt-1 text-sm text-[#1A3E2C] leading-relaxed">{handoff.changeNote}</p>
            </div>
          )}

          <section aria-labelledby="confirmed-actions-heading">
            <div className="flex items-baseline justify-between gap-4">
              <h2
                id="confirmed-actions-heading"
                className="font-serif text-xl font-medium text-[#1A1917]"
              >
                Confirmed actions
              </h2>
              <span className="text-xs text-[#6B665E] tabular-nums">
                {confirmedCount} {confirmedCount === 1 ? "item" : "items"}
              </span>
            </div>

            <div className="mt-3 bg-white border border-[#E2DDD2] rounded-xl divide-y divide-[#EBE6DC]">
              {confirmedCount > 0 ? (
                handoff.confirmedActions.map((item, idx) => (
                  <ActionItemRow key={`confirmed-${idx}-${item.task}`} item={item} />
                ))
              ) : (
                <div className="p-6 text-sm text-[#57534E]">
                  No confirmed actions yet. Clarify ownership below to move an open item here.
                </div>
              )}
            </div>
          </section>

          <section aria-labelledby="open-items-heading">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <h2
                  id="open-items-heading"
                  className="font-serif text-xl font-medium text-[#1A1917]"
                >
                  Open items
                </h2>
                <p className="mt-0.5 text-sm text-[#57534E]">
                  Proposals, questions, unclaimed tasks, or unresolved conflicts.
                </p>
              </div>
              <span className="text-xs text-[#6B665E] tabular-nums shrink-0">
                {openCount} {openCount === 1 ? "item" : "items"}
              </span>
            </div>

            <div className="mt-3 bg-[#F6F3EC] border border-[#DDD6C7] rounded-xl divide-y divide-[#E4DEC9]">
              {openCount > 0 ? (
                handoff.openItems.map((item, idx) => (
                  <ActionItemRow key={`open-${idx}-${item.task}`} item={item} />
                ))
              ) : (
                <div className="p-6 text-sm text-[#57534E]">
                  No open items remaining. All tasks have clear owners and details.
                </div>
              )}
            </div>
          </section>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-6">
          <form
            onSubmit={onApplyUpdate}
            className="bg-white border border-[#E2DDD2] rounded-xl p-5 sm:p-6"
          >
            {handoff.question && (
              <div className="mb-4 bg-[#EDF3EE]/70 border border-[#CFE0D4] rounded-lg p-3.5">
                <div className="text-xs font-semibold text-[#1B402D]">Question</div>
                <p className="mt-1 text-sm text-[#1A3E2C] leading-relaxed">{handoff.question}</p>
              </div>
            )}

            <label
              htmlFor="clarification-input"
              className="block text-sm font-medium text-[#1A1917]"
            >
              Clarify or correct a detail
            </label>
            <textarea
              id="clarification-input"
              rows={3}
              value={clarificationInput}
              onChange={(e) => onClarificationInputChange(e.target.value)}
              disabled={isUpdating}
              placeholder="e.g., Alex agreed to call the venue by Friday, or flyer is due Wednesday"
              className="mt-2 w-full rounded-lg border border-[#D4CEC1] bg-[#FCFBF8] px-3.5 py-2.5 text-sm leading-relaxed text-[#1A1917] placeholder:text-[#8A847A] focus:border-[#24533B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#24533B]/15 disabled:opacity-60"
            />

            {error && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-sm text-[#881C1C]"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-[#991B1B]" aria-hidden="true" />
                  <div className="flex-1 min-w-0">
                    <div className="font-medium">Update failed</div>
                    <p className="mt-0.5 text-xs leading-relaxed break-words">{error}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onRetry}
                  disabled={isUpdating}
                  className="mt-2.5 inline-flex items-center justify-center px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-md border border-[#F5B5B5] bg-white text-[#881C1C] hover:bg-[#FEE2E2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                disabled={isUpdating}
                className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 min-h-[42px] text-sm font-medium rounded-lg bg-[#24533B] text-white hover:bg-[#1B402D] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#24533B] focus-visible:ring-offset-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isUpdating ? "Applying update..." : "Apply update"}
              </button>
            </div>
          </form>

          <div className="bg-[#F6F3EC] border border-[#E2DDD2] rounded-xl p-5 sm:p-6 space-y-4">
            <h3 className="font-serif text-base font-medium text-[#1A1917]">Session notes</h3>

            <div>
              <div className="text-xs font-medium text-[#6B665E]">Original notes</div>
              <p className="mt-1.5 text-sm text-[#3A3733] leading-relaxed whitespace-pre-wrap break-words">
                {originalNotes.trim() ? originalNotes : "No notes supplied."}
              </p>
            </div>

            {clarifications.length > 0 && (
              <div className="pt-3 border-t border-[#E2DDD2]">
                <div className="text-xs font-medium text-[#6B665E]">Clarifications applied</div>
                <ol className="mt-2 space-y-2">
                  {clarifications.map((entry, idx) => (
                    <li key={entry.id} className="flex gap-2.5 text-sm text-[#3A3733] leading-relaxed">
                      <span className="text-xs font-medium text-[#6B665E] tabular-nums pt-0.5 shrink-0">
                        {String(idx + 1).padStart(2, "0")}.
                      </span>
                      <span className="break-words">{entry.text}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
