import 'dotenv/config';
import { initializeAgentExecutorWithOptions } from 'langchain/agents';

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
  };

  return candidate.status === 401 || candidate.code === 'invalid_api_key' || candidate.error?.code === 'invalid_api_key';
}

export async function runAgent(prompt: string) {
  const key = process.env.OPENAI_API_KEY;

  // If there's no API key, run a lightweight local fallback so the CLI doesn't crash.
  if (!key) {
    console.warn('WARNING: OPENAI_API_KEY not set. Running in mock fallback mode.');
    return getFallbackResponse(prompt);
  }

  try {
    // Lazy import the OpenAI LLM class to reduce top-level deprecation noise in some langchain versions.
    // Try the newer scoped package first, fall back to the older path if needed.
    let OpenAIClass: any;
    try {
      // @ts-ignore - dynamic import
      const mod = await import('@langchain/openai');
      OpenAIClass = (mod as any).OpenAI ?? mod;
    } catch {
      // @ts-ignore - dynamic import
      const mod = await import('langchain/llms/openai');
      OpenAIClass = (mod as any).OpenAI ?? (mod as any).default ?? mod;
    }

    const llm = new OpenAIClass({ temperature: 0.2, openAIApiKey: key });

    // Create a simple calculator tool using DynamicTool if available, otherwise use a minimal Tool wrapper
    let calcTool: any;
    try {
      // Dynamically load to support multiple langchain versions.
      // @ts-ignore
      const { DynamicTool: Dyn } = await import('langchain/tools');
      calcTool = new Dyn({
        name: 'calculator',
        description: 'Evaluate simple math expressions. Input should be a math expression like "12 * (3 + 4)"',
        func: async (input: string) => safeEvalMath(input || ''),
      });
    } catch {
      // fallback: plain object in case older lib expects a different shape
      calcTool = {
        name: 'calculator',
        description: 'Evaluate simple math expressions',
        call: async (input: string) => safeEvalMath(input || ''),
      };
    }

    // Initialize an agent executor with the tool and LLM
    const executor = await initializeAgentExecutorWithOptions([calcTool], llm, {
      agentType: 'zero-shot-react-description',
      maxIterations: 3,
    });

    const result = await executor.call({ input: prompt });
    return result.output;
  } catch (error) {
    if (isAuthenticationFailure(error)) {
      console.warn('WARNING: OPENAI_API_KEY was rejected. Running in mock fallback mode.');
      return getFallbackResponse(prompt);
    }

    throw error;
  }
}
