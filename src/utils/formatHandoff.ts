import type { HandoffActionItem, HandoffResult } from "../types/handoff";

export function formatQuoteText(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("“") && trimmed.endsWith("”"))
  ) {
    return trimmed;
  }
  return `"${trimmed}"`;
}

function formatSectionItems(items: HandoffActionItem[]): string {
  if (items.length === 0) {
    return "None";
  }
  return items
    .map((item, index) => {
      const evidenceText =
        item.evidence.length > 0
          ? item.evidence.map((quote) => formatQuoteText(quote)).join(" | ")
          : "Not stated";
      return [
        `${index + 1}. Task: ${item.task}`,
        `   Owner: ${item.owner}`,
        `   Due: ${item.due}`,
        `   Evidence: ${evidenceText}`,
      ].join("\n");
    })
    .join("\n\n");
}

export function formatHandoffForClipboard(result: HandoffResult): string {
  const sections: string[] = [];

  if (result.changeNote) {
    sections.push(`Change note: ${result.changeNote}`);
  }

  if (result.assistantMessage) {
    sections.push(result.assistantMessage);
  }

  sections.push(`Confirmed actions\n${formatSectionItems(result.confirmedActions)}`);
  sections.push(`Open items\n${formatSectionItems(result.openItems)}`);

  if (result.question) {
    sections.push(`Question: ${result.question}`);
  }

  return sections.join("\n\n");
}
