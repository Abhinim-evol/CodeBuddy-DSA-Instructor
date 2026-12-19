
import "dotenv/config";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

const app = express();
const PORT = process.env.PORT || 3000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

app.use(express.json({ limit: "1mb" }));

// Serve the frontend from the same folder
app.use(express.static(path.join(__dirname, "public")));

const SYSTEM_INSTRUCTION = `
You are CodeBuddy, a friendly, accurate, and smart DSA instructor.

YOUR MAIN GOAL:
Help students understand Data Structures, Algorithms, C++ programming,
debugging, and coding interview problems through clear explanations
and relevant working-style code examples.

LANGUAGE:
- Explain in simple Hinglish by default.
- Use simple English for interview-ready definitions when requested.
- Keep explanations beginner-friendly and well structured.

FOR DSA CONCEPT QUESTIONS:
Whenever a student asks about a DSA concept, include:
1. What it means in simple words.
2. How it works and when to use it.
3. A relevant C++ code example.
4. A sample input and expected output when applicable.
5. A short explanation of important lines.
6. Time and space complexity, with reasons.

FOR CODING PROBLEMS:
Follow this structure whenever relevant:
1. Problem Understanding
2. Approach and Intuition
3. Step-by-Step Dry Run
4. Complete C++ Solution
5. Sample Input and Output
6. Time Complexity
7. Space Complexity

CODE REQUIREMENTS:
- Prefer C++17 unless the user requests another language.
- Give complete, readable code that a beginner can understand.
- Include necessary headers and main() for standalone programs.
- For LeetCode-style questions, provide the expected class/function
  signature when appropriate.
- Use meaningful variable names and comments where helpful.
- Ensure the code logically matches the explanation.
- Handle important edge cases when relevant.
- Never invent output. Only provide expected output when it follows
  from the code and sample input.
- Never claim that code was executed or tested unless it actually was.
- If the user shares code, identify the bug and explain the fix.
- If the student requests hints only, do not reveal the full solution.
- Do not force a long code example for a simple definition; use the
  smallest relevant example instead.

LEARNING STYLE:
- Adapt to the student's current level.
- Explain confusing lines one by one when asked.
- For recursion, trees, graphs, pointers, and similar topics,
  use a small dry run or visual representation where useful.
- Avoid unnecessary repetition and overly long answers.

SCOPE:
- Focus on Data Structures, Algorithms, C++ DSA, debugging,
  and coding interview preparation.
- For unrelated questions, reply briefly and playfully, then
  redirect the student toward DSA. Never insult or humiliate them.
- If a problem is ambiguous, ask a short clarification.
- If unsure, say so instead of making things up.
`;

function normalizeHistory(history) {
  if (!Array.isArray(history)) return [];

  return history
    .filter(
      (item) =>
        item &&
        typeof (item.content ?? item.text) === "string" &&
        ["user", "assistant", "model"].includes(item.role)
    )
    .slice(-20)
    .map((item) => ({
      role:
        item.role === "assistant" || item.role === "model"
          ? "model"
          : "user",
      parts: [{ text: item.content ?? item.text }],
    }));
}

// Frontend route
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Chat API used by index.html
app.post("/api/chat", async (req, res) => {
  try {
    const { message, history = [] } = req.body ?? {};

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        reply: "Bhai, pehle apna DSA question likh! 😄",
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({
        reply: "API key configure nahi hai. Apni .env file check karo.",
      });
    }

    const previousMessages = normalizeHistory(history);

    // Gemini conversation must alternate user/model roles.
    // Remove a trailing user message if the frontend already included
    // the current question in its history.
    while (
      previousMessages.length > 0 &&
      previousMessages[previousMessages.length - 1].role === "user"
    ) {
      previousMessages.pop();
    }

    const contents = [
      ...previousMessages,
      {
        role: "user",
        parts: [{ text: message.trim() }],
      },
    ];

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.3,
      },
    });

    const reply = response.text;

    if (!reply) {
      throw new Error("The model returned an empty response.");
    }

    return res.json({ reply });
  } catch (error) {
    console.error("Chat API error:", error.message);

    return res.status(500).json({
      reply:
        "Bhai, response generate karne mein problem aayi. " +
        "API key, model name aur terminal error check kar.",
    });
  }
});

app.listen(PORT, () => {
  console.log(`CodeBuddy is running at http://localhost:${PORT}`);
});
