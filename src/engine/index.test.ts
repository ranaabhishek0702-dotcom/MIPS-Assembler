import { describe, it, expect } from "vitest";
import { runProgram } from "./index";

describe("engine stub (Phase 1)", () => {
  it("returns placeholder output for non-empty source code", () => {
    const result = runProgram("addi $t0, $zero, 5", "");
    expect(result).toEqual({
      output: "Engine not implemented yet.",
      error: null,
    });
  });

  it("handles empty source gracefully", () => {
    const result = runProgram("", "");
    expect(result.error).toContain("No MIPS code provided");
  });
});
