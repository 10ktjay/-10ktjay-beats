import { GoogleGenAI, type Content, type FunctionDeclaration } from "@google/genai";
import { WRITE_ACTIONS } from "@/lib/owner/assistant-actions";
import { READ_TOOLS, type ReadToolName } from "@/lib/owner/assistant-tools";

const WRITE_TOOL_NAMES = new Set(WRITE_ACTIONS.map((action) => action.replace(/\./g, "_")));

/** Current default when GEMINI_MODEL is unset. */
export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";

function declarations(): FunctionDeclaration[] {
  const days = {
    type: "object",
    properties: { days: { type: "number" } },
  };
  const empty = { type: "object", properties: {} };
  const payload = {
    type: "object",
    properties: { payload: { type: "object" } },
  };
  const reads: FunctionDeclaration[] = [
    { name: "orders_summary", description: "Recent paid and open orders. Read only.", parametersJsonSchema: days },
    { name: "bookings_summary", description: "Recent studio bookings. Read only.", parametersJsonSchema: days },
    { name: "donations_summary", description: "Recent tips. Read only.", parametersJsonSchema: days },
    { name: "promo_summary", description: "Active promo codes and use counts. Read only.", parametersJsonSchema: empty },
    { name: "pending_reactions", description: "Pending Listen & React submissions. Read only.", parametersJsonSchema: empty },
    { name: "beats_summary", description: "Latest beats, packs, and vault items without file keys. Read only.", parametersJsonSchema: empty },
  ];
  const writes: FunctionDeclaration[] = WRITE_ACTIONS.map((action) => ({
    name: action.replace(/\./g, "_"),
    description: `Propose ${action}. Do not claim it was applied. The owner must approve it.`,
    parametersJsonSchema: payload,
  }));
  return [...reads, ...writes];
}

export type AssistantProposal = {
  action: string;
  summary: string;
  payload: unknown;
};

function daysArg(args: Record<string, unknown> | undefined, fallback: number) {
  const n = Number(args?.days);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(30, Math.max(1, Math.floor(n)));
}

async function runRead(name: string, args: Record<string, unknown> | undefined) {
  if (name === "orders_summary") return READ_TOOLS.orders_summary(daysArg(args, 1));
  if (name === "bookings_summary") return READ_TOOLS.bookings_summary(daysArg(args, 7));
  if (name === "donations_summary") return READ_TOOLS.donations_summary(daysArg(args, 1));
  if (name === "promo_summary") return READ_TOOLS.promo_summary();
  if (name === "pending_reactions") return READ_TOOLS.pending_reactions();
  if (name === "beats_summary") return READ_TOOLS.beats_summary();
  return { error: "Unknown read tool." };
}

function proposalFromCall(name: string, args: Record<string, unknown> | undefined): AssistantProposal {
  const action = name.replace(/_/g, ".");
  const payload = args?.payload && typeof args.payload === "object" ? args.payload : args ?? {};
  return {
    action,
    summary: `Proposed ${action}. Nothing has been changed yet.`,
    payload,
  };
}

function errorText(err: unknown) {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

function isInvalidOrRetiredModelError(message: string) {
  return /(?:^|\D)404(?:\D|$)|not[\s_-]?found|is not found|was not found|not supported|unsupported model|unknown model|invalid(?:\s+\w+)*\s+model|model[^\n]{0,80}(?:invalid|retired|deprecated)|retired|deprecated model|NOT_FOUND/i.test(
    message,
  );
}

function isQuotaOrRateLimitError(message: string) {
  return /(?:^|\D)429(?:\D|$)|resource[\s_-]?exhausted|quota|rate[\s_-]?limit|too many requests|RESOURCE_EXHAUSTED/i.test(
    message,
  );
}

function isBillingError(message: string) {
  return /billing|payment[\s_-]?required|insufficient[\s_-]?(?:funds|credit)|(?:^|\D)402(?:\D|$)|CONSUMER_SUSPENDED|PERMISSION_DENIED[^\n]{0,80}billing/i.test(
    message,
  );
}

export function mapGeminiFailure(err: unknown, model: string): { status: number; error: string } {
  const message = errorText(err);
  if (isInvalidOrRetiredModelError(message)) {
    return {
      status: 502,
      error: `Invalid or retired Gemini model "${model}". Set GEMINI_MODEL to a current model such as ${DEFAULT_GEMINI_MODEL}, or clear it to use the default.`,
    };
  }
  if (isBillingError(message)) {
    return {
      status: 402,
      error: "Gemini API billing is not active or the project cannot be charged. Check billing for this API key in Google AI Studio.",
    };
  }
  if (isQuotaOrRateLimitError(message)) {
    return {
      status: 429,
      error: "Gemini API quota or rate limit exceeded. Wait a moment or check quota and billing in Google AI Studio.",
    };
  }
  return {
    status: 502,
    error: message.trim() ? `Gemini request failed: ${message.slice(0, 280)}` : "The assistant could not answer.",
  };
}

export function preferredGeminiModel() {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

async function generateContent(
  ai: GoogleGenAI,
  model: string,
  contents: Content[],
) {
  return ai.models.generateContent({
    model,
    contents,
    config: {
      systemInstruction:
        "You are the studio owner's private assistant for 10K UNDERGROUNDMIX. Use read tools for facts. For any change to prices, Master Sale, promos, refunds, deletes, roles, or email, call the matching propose tool and tell the owner they must press Approve & Apply. Never say a write already happened.",
      tools: [{ functionDeclarations: declarations() }],
    },
  });
}

async function generateWithModelFallback(ai: GoogleGenAI, preferred: string, contents: Content[]) {
  try {
    return { response: await generateContent(ai, preferred, contents), model: preferred };
  } catch (err) {
    if (preferred !== DEFAULT_GEMINI_MODEL && isInvalidOrRetiredModelError(errorText(err))) {
      try {
        const response = await generateContent(ai, DEFAULT_GEMINI_MODEL, contents);
        return { response, model: DEFAULT_GEMINI_MODEL, fellBackFrom: preferred };
      } catch (fallbackErr) {
        throw Object.assign(fallbackErr instanceof Error ? fallbackErr : new Error(errorText(fallbackErr)), {
          attemptedModel: DEFAULT_GEMINI_MODEL,
          preferredModel: preferred,
        });
      }
    }
    throw Object.assign(err instanceof Error ? err : new Error(errorText(err)), {
      attemptedModel: preferred,
    });
  }
}

export async function runOwnerAssistant(message: string) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return { ok: false as const, status: 503, error: "GEMINI_API_KEY is not configured." };
  }
  const ai = new GoogleGenAI({ apiKey });
  const preferred = preferredGeminiModel();
  const contents: Content[] = [
    {
      role: "user",
      parts: [{ text: message.slice(0, 4000) }],
    },
  ];
  const proposals: AssistantProposal[] = [];
  let activeModel = preferred;

  try {
    for (let turn = 0; turn < 4; turn += 1) {
      const { response, model, fellBackFrom } = await generateWithModelFallback(ai, activeModel, contents);
      activeModel = model;
      if (fellBackFrom && turn === 0) {
        console.warn(
          `[assistant] GEMINI_MODEL "${fellBackFrom}" is invalid or retired; falling back to ${DEFAULT_GEMINI_MODEL}.`,
        );
      }
      const calls = response.functionCalls ?? [];
      if (!calls.length) {
        return { ok: true as const, reply: response.text || "No reply.", proposals };
      }
      const responseParts: Content["parts"] = [];
      for (const call of calls) {
        const name = call.name || "";
        const args = call.args;
        if (
          (Object.keys(READ_TOOLS) as ReadToolName[]).includes(name as ReadToolName) ||
          name.endsWith("_summary") ||
          name === "pending_reactions"
        ) {
          const result = await runRead(name, args);
          responseParts.push({ functionResponse: { name, id: call.id, response: { result } } });
          continue;
        }
        if (WRITE_TOOL_NAMES.has(name)) {
          const proposal = proposalFromCall(name, args);
          proposals.push(proposal);
          responseParts.push({
            functionResponse: {
              name,
              id: call.id,
              response: { proposed: true, action: proposal.action, note: "Waiting for owner approval." },
            },
          });
          continue;
        }
        responseParts.push({ functionResponse: { name, id: call.id, response: { error: "Tool not available." } } });
      }
      contents.push({ role: "model", parts: calls.map((call) => ({ functionCall: call })) });
      contents.push({ role: "user", parts: responseParts });
    }
  } catch (err) {
    const attempted =
      err && typeof err === "object" && "attemptedModel" in err && typeof (err as { attemptedModel?: unknown }).attemptedModel === "string"
        ? (err as { attemptedModel: string }).attemptedModel
        : activeModel;
    const mapped = mapGeminiFailure(err, attempted);
    return { ok: false as const, status: mapped.status, error: mapped.error };
  }

  return {
    ok: true as const,
    reply: proposals.length
      ? "I drafted changes for you to approve. Nothing was applied."
      : "I could not finish that in a few steps. Try a narrower question.",
    proposals,
  };
}
