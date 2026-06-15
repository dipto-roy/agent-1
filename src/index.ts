#!/usr/bin/env node
import { runAgent } from './agent.js';

// If Node type definitions are not installed, provide a minimal declaration for `process` to
// avoid TS2304/TS2591 errors when compiling this CLI entrypoint.
declare const process: any;

async function main() {
  const arg = process.argv.slice(2).join(' ');
  if (!arg) {
    console.log('Usage: npm run dev "Your question here"');
    process.exit(1);
  }
  try {
    const out = await runAgent(arg);
    console.log('\n--- Agent response ---\n');
    console.log(out);
  } catch (e) {
    console.error('Agent error:', e);
    process.exit(2);
  }
}

// Run the CLI main when invoked directly
main();
