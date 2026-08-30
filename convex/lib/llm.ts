const OPENAI_URL = "https://api.openai.com/v1/chat/completions";

export function llmAvailable(): boolean {
  return Boolean(process.env.OPENAI_API_KEY);
}

/**
 * Calls the chat completions API with a strict JSON schema and returns the
 * parsed object. Throws if no key is configured — callers decide whether to
 * fall back to a deterministic path.
 */
export async function jsonCompletion<T>(opts: {
  system: string;
  user: string;
  schemaName: string;
  schema: Record<string, unknown>;
  temperature?: number;
}): Promise<T> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is not set");
  const model = process.env.OPENAI_MODEL ?? "gpt-4.1-mini";

  const res = await fetch(OPENAI_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: opts.temperature ?? 0.2,
      messages: [
        { role: "system", content: opts.system },
        { role: "user", content: opts.user },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: opts.schemaName,
          strict: true,
          schema: opts.schema,
        },
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`OpenAI ${res.status}: ${await res.text()}`);
  }
  const body = (await res.json()) as {
    choices: Array<{ message: { content: string } }>;
  };
  return JSON.parse(body.choices[0].message.content) as T;
}

export function obj(
  properties: Record<string, unknown>,
  required?: string[],
): Record<string, unknown> {
  return {
    type: "object",
    properties,
    required: required ?? Object.keys(properties),
    additionalProperties: false,
  };
}

export const str = { type: "string" } as const;
export const num = { type: "number" } as const;
export const bool = { type: "boolean" } as const;
export const arr = (items: unknown) => ({ type: "array", items });
export const enumOf = (values: string[]) => ({ type: "string", enum: values });
