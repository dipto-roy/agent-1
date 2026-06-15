# LangChain + LangGraph TypeScript Agent Example

Minimal starter showing how to wire LangChain and LangGraph in TypeScript.

Quickstart

1. Copy .env.example to .env and set OPENAI_API_KEY
2. Install deps: npm install
3. LangGraph: this example doesn't install a langgraph runtime package because the package name varies. If you want to use LangGraph, follow its install docs and integrate the runtime or UI after the base project is working.
4. Run in dev mode: set your key and run the command in one line:

   OPENAI_API_KEY=sk-XXX npm run dev -- "What is 12 * 7?"

   Or copy .env.example -> .env and run:

   npm run dev -- "Tell me a joke"
3. Run in dev mode: npm run dev "What is 12 * 7?"
4. Or build + run:
   npm run build
   npm start "Tell me a joke"

Notes
- This is a minimal example. Check package docs for exact API details if you use different versions of langchain/langgraph.
