// Hold the Line: the one small backend the app needs.
// The app on GitHub Pages is public, so the Claude API key can never live in it.
// This function holds the key as a Firebase secret and passes the app's requests to Claude.
// Only requests that carry your passcode get through.

import { onRequest } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import Anthropic from "@anthropic-ai/sdk";
import { timingSafeEqual } from "node:crypto";

const ANTHROPIC_API_KEY = defineSecret("ANTHROPIC_API_KEY");
const HTL_PASSCODE = defineSecret("HTL_PASSCODE");

const MODEL = "claude-opus-5-5";
const MAX_CHARS = 60000; // a whole request, all messages together

const SYSTEM = `You are the AI inside Hold the Line, a private practice app used by one adult professional phone-line performer to rehearse her own legal adult work. Every person in it is an adult. Follow the app's instructions in each request exactly, stay in the voice and format it asks for, and when it asks for JSON, answer with the JSON object only.`;

function sameSecret(given, real) {
  const a = Buffer.from(String(given || ""));
  const b = Buffer.from(String(real || ""));
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

function cleanMessages(body) {
  let msgs;
  if (Array.isArray(body.messages)) {
    msgs = body.messages
      .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
      .map((m) => ({ role: m.role, content: m.content }));
  } else if (typeof body.prompt === "string" && body.prompt.trim()) {
    msgs = [{ role: "user", content: body.prompt }];
  } else {
    return null;
  }
  // The API wants the first turn to be the user's and turns to alternate.
  const merged = [];
  for (const m of msgs) {
    const last = merged[merged.length - 1];
    if (last && last.role === m.role) last.content += "\n\n" + m.content;
    else merged.push({ ...m });
  }
  if (!merged.length || merged[0].role !== "user") merged.unshift({ role: "user", content: "[The call connects.]" });
  if (merged[merged.length - 1].role !== "user") merged.push({ role: "user", content: "[Go on.]" });
  const size = merged.reduce((n, m) => n + m.content.length, 0);
  return size > MAX_CHARS ? null : merged;
}

export const holdTheLine = onRequest(
  {
    cors: ["https://tee818.github.io", /^http:\/\/localhost(:\d+)?$/],
    secrets: [ANTHROPIC_API_KEY, HTL_PASSCODE],
    timeoutSeconds: 120,
    memory: "256MiB",
    maxInstances: 3,
  },
  async (req, res) => {
    if (req.method !== "POST") return res.status(405).json({ error: "Use POST." });
    if (!sameSecret(req.get("x-htl-key"), HTL_PASSCODE.value())) {
      return res.status(401).json({ error: "wrong_passcode" });
    }
    const body = req.body || {};
    if (body.ping) return res.json({ ok: true });

    const messages = cleanMessages(body);
    if (!messages) return res.status(400).json({ error: "bad_request" });
    const quick = body.tier === "quick";

    const client = new Anthropic({ apiKey: ANTHROPIC_API_KEY.value() });
    try {
      const r = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 16000,
        system: SYSTEM,
        messages,
        output_config: { effort: quick ? "low" : "medium" },
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      });
      if (r.stop_reason === "refusal") return res.status(422).json({ error: "refused" });
      const text = r.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
      return res.json({ text, usage: { input: r.usage?.input_tokens, output: r.usage?.output_tokens } });
    } catch (e) {
      const status = e?.status || 500;
      console.error("Claude request failed", status, e?.message);
      return res.status(status === 429 ? 429 : 502).json({ error: status === 429 ? "busy" : "upstream", status });
    }
  }
);
