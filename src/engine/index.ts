import { Assembler } from "./assembler";
import { Simulator } from "./simulator";
import { EngineError, RunResult } from "./types";

export * from "./types";
export * from "./registers";
export * from "./lexer";
export * from "./encoder";
export * from "./assembler";
export * from "./memory";
export * from "./simulator";
export * from "./session";

/**
 * Pure TypeScript execution engine for MIPS assembly and simulation.
 * Assembles and simulates MIPS programs client-side with zero external dependencies.
 */
export function runProgram(source: string, input: string = ""): RunResult {
  const trimmed = source.trim();
  if (!trimmed) {
    return {
      output: "",
      error: "Error: No MIPS code provided.",
      errorLine: 1,
    };
  }

  try {
    const assembler = new Assembler(source);
    const program = assembler.assemble();

    const simulator = new Simulator(program, input);
    return simulator.run();
  } catch (err: unknown) {
    if (err instanceof EngineError) {
      return {
        output: "",
        error: err.message,
        errorLine: err.line,
      };
    }
    const message = err instanceof Error ? err.message : String(err);
    return {
      output: "",
      error: message,
      errorLine: null,
    };
  }
}
