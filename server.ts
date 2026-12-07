import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI, Type } from "@google/genai";
import type { HandoffActionItem, HandoffResult } from "./src/types/handoff.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FINAL_SYSTEM_INSTRUCTION = `You are Handoff, a meeting recap assistant for student project teams. Turn the supplied meeting notes into a concise action list. Identify each task, who owns it, and when it is due. Point out outstanding questions and help the user revise the handoff when they clarify a detail. Use the notes and user clarifications as your sources. Keep the language suitable for sharing with teammates.

## Evidence and questions
For each action show Task, Owner, Due, and Evidence. Quote the shortest exact passage that supports the assignment, including speaker attribution when needed. Ask at most one question, only about a missing or contradictory task field. If every field is supported, end with the action list.

## Commitment check
Separate Confirmed actions from Open items. Put a proposal, a question, or explicitly unclaimed work in Open items; never treat the person mentioned as its owner. An accepted task with a missing due date stays confirmed and shows “Not stated” for Due. Prioritize resolving ownership over asking about dates.

## Conflicting records
Combine mentions of the same task into one action. If two sources disagree without an explicit correction, keep both values and their source labels in the disputed field, quote each source separately, and add a linked deadline or ownership decision to Open items. Do not choose by list order.

## Corrections and scope
When an explicit correction changes an existing action, update only that field, retain other actions, and add one Change note naming the item and the old and new values. An explicit correction resolves that conflict. If no usable notes are supplied, ask for them. For an unrelated request, briefly redirect to the meeting handoff.`;

const actionItemSchema = {
  type: Type.OBJECT,
  properties: {
    task: {
      type: Type.STRING,
      description: "Concise description of the task or open decision.",
    },
    owner: {
      type: Type.STRING,
      description:
        "Confirmed owner name, 'Unclaimed' / 'Not stated' if nobody accepted it, or both values with source labels when sources disagree. Never assign a mentioned person as owner for unclaimed work.",
    },
    due: {
      type: Type.STRING,
      description:
        "Due date/time if explicitly stated, 'Not stated' if missing, or both values with source labels when sources disagree.",
    },
    evidence: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "Shortest exact quoted passage(s) from the notes or clarifications supporting this item, with speaker or source attribution when needed. Quote conflicting sources separately.",
    },
  },
  required: ["task", "owner", "due", "evidence"],
};

const handoffResponseSchema = {
  type: Type.OBJECT,
  properties: {
    confirmedActions: {
      type: Type.ARRAY,
      items: actionItemSchema,
      description:
        "Confirmed actions with an explicit commitment/owner. Accepted tasks missing a due date stay here with Due = 'Not stated'.",
    },
    openItems: {
      type: Type.ARRAY,
      items: actionItemSchema,
      description:
        "Proposals, questions, explicitly unclaimed tasks, and linked deadline or ownership decisions from conflicting records.",
    },
    changeNote: {
      type: Type.STRING,
      description:
        "When an explicit correction changes an existing action, provide one concise note naming the item and the old and new values (without repeating a 'Change note:' prefix). Empty string if no existing action changed.",
    },
    question: {
      type: Type.STRING,
      description:
        "At most one question about a missing or contradictory task field (prioritize ownership over dates). Empty string if every field is supported or when asking for usable notes / redirecting.",
    },
    assistantMessage: {
      type: Type.STRING,
      description:
        "Only populate when no usable notes are supplied (ask for usable meeting notes) or when the request is unrelated (briefly redirect to the meeting handoff). Empty string otherwise.",
    },
  },
  required: ["confirmedActions", "openItems"],
};

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "GEMINI_API_KEY is not configured on the server. Add your API key in Settings > Secrets."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function sanitizeItems(raw: unknown): HandoffActionItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item) => {
      const evidenceList = Array.isArray(item.evidence)
        ? item.evidence.map((entry) => String(entry).trim()).filter(Boolean)
        : typeof item.evidence === "string" && item.evidence.trim()
          ? [item.evidence.trim()]
          : [];
      return {
        task: String(item.task ?? "").trim() || "Unspecified task",
        owner: String(item.owner ?? "").trim() || "Not stated",
        due: String(item.due ?? "").trim() || "Not stated",
        evidence: evidenceList,
      };
    });
}

function parseHandoffJson(rawText: string | undefined): HandoffResult {
  if (!rawText || !rawText.trim()) {
    throw new Error("Gemini returned an empty response. Please retry.");
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawText.trim()) as Record<string, unknown>;
  } catch {
    throw new Error("Gemini returned malformed output that could not be parsed. Please retry.");
  }

  const rawChangeNote =
    typeof parsed.changeNote === "string" ? parsed.changeNote.trim().replace(/^Change note:\s*/i, "") : "";
  const rawQuestion = typeof parsed.question === "string" ? parsed.question.trim() : "";
  const rawMessage = typeof parsed.assistantMessage === "string" ? parsed.assistantMessage.trim() : "";

  return {
    confirmedActions: sanitizeItems(parsed.confirmedActions),
    openItems: sanitizeItems(parsed.openItems),
    changeNote: rawChangeNote || null,
    question: rawQuestion || null,
    assistantMessage: rawMessage || null,
  };
}

function extractReadableErrorMessage(rawMessage: string): string {
  const trimmed = rawMessage.trim();
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: { message?: string }; message?: string };
      if (parsed?.error?.message) return parsed.error.message;
      if (parsed?.message) return parsed.message;
    } catch {
      // Fall back to raw message
    }
  }
  return trimmed;
}

function formatApiError(err: unknown): { status: number; message: string } {
  if (err instanceof Error) {
    const rawMsg = err.message || "Unexpected server error.";
    const msg = extractReadableErrorMessage(rawMsg);
    if (msg.includes("GEMINI_API_KEY is not configured")) {
      return { status: 500, message: msg };
    }
    if (rawMsg.includes("PERMISSION_DENIED") || rawMsg.includes("403") || rawMsg.includes("API_KEY_INVALID")) {
      return {
        status: 403,
        message: "Gemini API key was rejected. Check your key in Settings > Secrets and try again.",
      };
    }
    if (rawMsg.includes("RESOURCE_EXHAUSTED") || rawMsg.includes("429")) {
      return {
        status: 429,
        message: "Gemini rate limit or quota reached. Please wait a moment and retry.",
      };
    }
    if (rawMsg.includes("UNAVAILABLE") || rawMsg.includes("503")) {
      return {
        status: 503,
        message: msg,
      };
    }
    if (rawMsg.includes("NOT_FOUND") || rawMsg.includes("404")) {
      return {
        status: 404,
        message: "Requested Gemini model could not be found.",
      };
    }
    return { status: 502, message: msg };
  }
  return { status: 500, message: "An unexpected error occurred while contacting Gemini." };
}

async function generateWithTransientRetry(
  ai: GoogleGenAI,
  prompt: string
): Promise<string | undefined> {
  const primaryModel = "gemini-4-hydrogen";
  const backupModel = "gemini-3.5-flash-lite";
  const generate = async (model: string) => {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction: FINAL_SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        responseSchema: handoffResponseSchema,
      },
    });
    return response.text;
  };

  try {
    return await generate(primaryModel);
  } catch (err) {
    const status = typeof err === "object" && err !== null && "status" in err
      ? Number(err.status) : undefined;
    const message = err instanceof Error ? err.message : "";
    const unavailable = status === 503 || /\b503\b|\bUNAVAILABLE\b|experiencing high demand/i.test(message);
    const serverError = status === 500 || /\b500\b/.test(message);
    if (!unavailable && !serverError) throw err;

    await new Promise((resolve) => setTimeout(resolve, 1000));
    return generate(unavailable ? backupModel : primaryModel);
  }
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  app.post("/api/handoff/extract", async (req, res) => {
    try {
      const notes = typeof req.body?.notes === "string" ? req.body.notes : "";
      const ai = getGeminiClient();

      const prompt = [
        "Extract a meeting handoff from the supplied notes below.",
        "Follow every rule in your instructions. Do not invent or guess missing owners or due dates.",
        "Leave changeNote as an empty string on initial extraction.",
        "",
        "Supplied meeting notes:",
        notes.trim() ? notes : "(no notes supplied)",
      ].join("\n");

      const responseText = await generateWithTransientRetry(ai, prompt);
      const result = parseHandoffJson(responseText);
      res.json(result);
    } catch (err) {
      console.error("Error in /api/handoff/extract:", err);
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post("/api/handoff/revise", async (req, res) => {
    try {
      const originalNotes = typeof req.body?.originalNotes === "string" ? req.body.originalNotes : "";
      const rawClarifications = Array.isArray(req.body?.clarifications)
        ? req.body.clarifications
        : [];
      const clarifications: string[] = rawClarifications.filter(
        (c: unknown): c is string => typeof c === "string"
      );
      const currentHandoff = req.body?.currentHandoff as HandoffResult | undefined;
      const newClarification =
        typeof req.body?.newClarification === "string" ? req.body.newClarification : "";

      if (!newClarification.trim()) {
        res.status(400).json({ error: "Please enter a clarification or update before applying." });
        return;
      }

      const ai = getGeminiClient();

      const priorClarificationBlock =
        clarifications.length > 0
          ? clarifications.map((c: string, idx: number) => `${idx + 1}. ${c}`).join("\n")
          : "(none)";

      const prompt = [
        "Revise the current meeting handoff using the original notes, prior clarifications, and the latest user input.",
        "Rules reminder:",
        "- If the latest input clarifies a missing field or resolves an open item, update the handoff accordingly with exact supporting quotes from the notes/clarification.",
        "- When an explicit correction changes an existing action, update only that field, retain all other actions, resolve the matching conflict if applicable, and set changeNote to one note naming the item and the old and new values.",
        "- If the latest input is an unrelated request, keep confirmedActions and openItems unchanged, leave changeNote empty, and set assistantMessage to a brief redirect back to the meeting handoff.",
        "- Do not fill unknown owners or due dates with guesses.",
        "",
        "Original meeting notes:",
        originalNotes.trim() ? originalNotes : "(no notes supplied)",
        "",
        "Earlier clarifications in this session:",
        priorClarificationBlock,
        "",
        "Current handoff JSON:",
        JSON.stringify(currentHandoff ?? { confirmedActions: [], openItems: [] }, null, 2),
        "",
        "Latest user clarification:",
        newClarification,
      ].join("\n");

      const responseText = await generateWithTransientRetry(ai, prompt);
      const result = parseHandoffJson(responseText);
      res.json(result);
    } catch (err) {
      console.error("Error in /api/handoff/revise:", err);
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("/{*splat}", (_req, res) => {
      const indexHtml = path.join(distPath, "index.html");
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send("Application build not found.");
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(`Handoff server listening on http://0.0.0.0:${port}`);
  });
}

createApp().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
