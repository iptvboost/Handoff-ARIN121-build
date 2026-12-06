# Handoff

Handoff turns student team meeting notes into confirmed actions and open decisions. Each item includes the wording that supports it. Teammates can clarify an assignment, review the updated handoff and copy it.

[Open the published application](https://handoff-1.ai.studio/) · [Prompt versions and Build instructions](https://github.com/iptvboost/Handoff-ARIN121-prompts)

## Run locally

Install the dependencies with `npm install`. Copy `.env.example` to `.env` and set `GEMINI_API_KEY` to a server-side key with access to the configured Gemini model. Run `npm run dev` and open the local address printed by the server.

## Source

The repository contains the application files exported from Google AI Studio Build. The React interface lives in `src/`. The Express server in `server.ts` sends the original notes, clarifications and tested instructions to Gemini. The sample meeting notes are fictional.
