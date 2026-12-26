import { pool } from "@/src/lib/db/pool";

export type AiCompletionResult = {
  text: string;
  model: string;
  provider: "openai" | "gemini" | "deterministic";
  inputTokens: number | null;
  outputTokens: number | null;
};

export function getConfiguredAiProvider(): "openai" | "gemini" | "none" {
  if (process.env.OPENAI_API_KEY?.trim()) return "openai";
  if (process.env.GEMINI_API_KEY?.trim()) return "gemini";
  return "none";
}

export async function generateAiText(params: {
  systemPrompt: string;
  userPrompt: string;
  jsonMode?: boolean;
  temperature?: number;
  timeoutMs?: number;
}): Promise<AiCompletionResult | null> {
  const provider = getConfiguredAiProvider();
  if (provider === "none") {
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    params.timeoutMs ?? 25_000
  );

  try {
    if (provider === "openai") {
      const apiKey = process.env.OPENAI_API_KEY!.trim();
      const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";

      const response = await fetch(
        "https://api.openai.com/v1/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            temperature: params.temperature ?? 0.3,
            ...(params.jsonMode
              ? { response_format: { type: "json_object" } }
              : {}),
            messages: [
              { role: "system", content: params.systemPrompt },
              { role: "user", content: params.userPrompt },
            ],
          }),
          signal: controller.signal,
        }
      );

      if (!response.ok) {
        const errText = await response.text().catch(() => "");
        throw new Error(
          `OpenAI request failed (${response.status}): ${errText.slice(0, 200)}`
        );
      }

      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };

      const text = data.choices?.[0]?.message?.content?.trim();
      if (!text) return null;

      return {
        text,
        model,
        provider: "openai",
        inputTokens: data.usage?.prompt_tokens ?? null,
        outputTokens: data.usage?.completion_tokens ?? null,
      };
    }

    // Google Gemini REST API
    const apiKey = process.env.GEMINI_API_KEY!.trim();
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.0-flash";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: params.systemPrompt }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: params.userPrompt }],
          },
        ],
        generationConfig: {
          temperature: params.temperature ?? 0.3,
          ...(params.jsonMode
            ? { responseMimeType: "application/json" }
            : {}),
        },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(
        `Gemini request failed (${response.status}): ${errText.slice(0, 200)}`
      );
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
      };
    };

    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) return null;

    return {
      text,
      model,
      provider: "gemini",
      inputTokens: data.usageMetadata?.promptTokenCount ?? null,
      outputTokens: data.usageMetadata?.candidatesTokenCount ?? null,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function logAiGeneration(params: {
  userId?: number | null;
  opportunityId?: number | null;
  type: "LEAD_ENRICHMENT" | "OUTREACH_EMAIL";
  model: string;
  prompt: string;
  output: string;
  inputTokens?: number | null;
  outputTokens?: number | null;
}): Promise<number | null> {
  try {
    const res = await pool.query<{ id: number }>(
      `
      INSERT INTO "aIGeneration"
        ("userId", "opportunityId", "type", "model", "prompt", "output", "inputTokens", "outputTokens")
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING "id"
      `,
      [
        params.userId ?? null,
        params.opportunityId ?? null,
        params.type,
        params.model,
        params.prompt.slice(0, 8000),
        params.output.slice(0, 12000),
        params.inputTokens ?? null,
        params.outputTokens ?? null,
      ]
    );
    return res.rows[0]?.id ?? null;
  } catch (error) {
    console.error("Failed to persist AIGeneration record:", error);
    return null;
  }
}
