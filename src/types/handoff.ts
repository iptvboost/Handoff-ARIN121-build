export interface HandoffActionItem {
  task: string;
  owner: string;
  due: string;
  evidence: string[];
}

export interface HandoffResult {
  confirmedActions: HandoffActionItem[];
  openItems: HandoffActionItem[];
  changeNote: string | null;
  question: string | null;
  assistantMessage: string | null;
}

export interface ClarificationEntry {
  id: string;
  text: string;
}
