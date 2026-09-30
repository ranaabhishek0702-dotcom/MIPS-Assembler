export interface RunResult {
  output: string;
  error: string | null;
}

/**
 * Pure TypeScript execution stub for MIPS program simulation.
 * In Phase 1, this returns a placeholder response without DOM, Next.js, or React dependencies.
 */
export function runProgram(source: string, input: string): RunResult {
  // Mark input as referenced for strict lint checks
  void input;

  // Stub for Phase 1: Later phases will assemble and simulate the code client-side
  if (!source.trim()) {
    return {
      output: "",
      error: "Error: No MIPS code provided.",
    };
  }

  return {
    output: "Engine not implemented yet.",
    error: null,
  };
}
