import 'dotenv/config';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';

declare const process: {
  env: Record<string, string | undefined>;
};

// Simple, guarded calculator function. Only allows digits, whitespace and math operators.
function safeEvalMath(expr: string): string {
  const allowed = /^[0-9+\-*/().\s]+$/;
  if (!allowed.test(expr)) {
    return 'Error: expression contains disallowed characters.';
  }
  try {
    // eslint-disable-next-line no-new-func
    const fn = new Function(`return (${expr})`);
    const res = fn();
    return String(res);
  } catch (e) {
    return `Error evaluating expression: ${String(e)}`;
  }
}

function getFallbackResponse(prompt: string): string {
  const trimmedPrompt = prompt.trim();
  const mathLike = /^[0-9+\-*/().\s]+$/.test(trimmedPrompt);

  if (mathLike) {
    return safeEvalMath(trimmedPrompt);
  }

  return `Mock response: would have asked the LLM: "${prompt}"`;
}

function isAuthenticationFailure(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const candidate = error as {
    status?: unknown;
    code?: unknown;
    error?: { code?: unknown };
    message?: unknown;
  };

  const message = typeof candidate.message === 'string' ? candidate.message.toLowerCase() : '';

  return (
    candidate.status === 401 ||
    candidate.code === 'invalid_api_key' ||
    candidate.error?.code === 'invalid_api_key' ||
    message.includes('invalid api key') ||
    message.includes('incorrect api key') ||
    message.includes('api key') ||
    message.includes('apikey')
  );
}

function isUnsupportedModelFailure(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const candidate = error as {
    status?: unknown;
    message?: unknown;
  };

  const message = typeof candidate.message === 'string' ? candidate.message.toLowerCase() : '';

  return (
    candidate.status === 404 ||
    message.includes('model is not found') ||
    message.includes('model is not supported') ||
    (message.includes('model') && message.includes('not found')) ||
    (message.includes('model') && message.includes('not supported'))
  );
}

function formatModelResponseContent(content: unknown): string {
  if (typeof content === 'string') {
    return content;
  }

  if (Array.isArray(content)) {
    const parts = content
      .map((part) => {
        if (!part || typeof part !== 'object') {
          return '';
        }

        const candidate = part as { text?: unknown };
        return typeof candidate.text === 'string' ? candidate.text : '';
      })
      .filter(Boolean);

    return parts.join(' ').trim();
  }

  return String(content);
}

export async function runAgent(prompt: string) {
  const key = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY;

  // If there's no API key, run a lightweight local fallback so the CLI doesn't crash.
  if (!key) {
    console.warn('WARNING: GEMINI_API_KEY not set. Running in mock fallback mode.');
    return getFallbackResponse(prompt);
  }

  try {
    if (/^[0-9+\-*/().\s]+$/.test(prompt.trim())) {
      return safeEvalMath(prompt.trim());
    }

    const modelCandidates = Array.from(
      new Set([
        process.env.GEMINI_MODEL,
        'gemini-2.5-flash',
        'gemini-2.0-flash',
        'gemini-1.5-flash-latest',
      ].filter((candidate): candidate is string => Boolean(candidate))),
    );

    let lastError: unknown;

    for (const model of modelCandidates) {
      try {
        const llm = new ChatGoogleGenerativeAI({
          apiKey: key,
          model,
          temperature: 0.2,
        });

        const result = await llm.invoke(prompt);
        return formatModelResponseContent(result.content);
      } catch (error) {
        lastError = error;

        if (isAuthenticationFailure(error)) {
          console.warn('WARNING: GEMINI_API_KEY was rejected. Running in mock fallback mode.');
          return getFallbackResponse(prompt);
        }

        if (!isUnsupportedModelFailure(error)) {
          throw error;
        }
      }
    }

    throw new Error(`Unable to use Gemini with the available model candidates: ${modelCandidates.join(', ')}${lastError ? `; last error: ${String(lastError)}` : ''}`);
  } catch (error) {
    if (isAuthenticationFailure(error)) {
      console.warn('WARNING: GEMINI_API_KEY was rejected. Running in mock fallback mode.');
      return getFallbackResponse(prompt);
    }

    throw error;
  }
}
