import { describe, it, expect } from "vitest";
import {
  directives,
  instructions,
  pseudoInstructions,
  registers,
  MIPS_LANGUAGE_ID,
  MIPS_THEME_DARK,
} from "./mipsLanguage";

describe("MIPS Monaco language definition", () => {
  it("defines standard constants", () => {
    expect(MIPS_LANGUAGE_ID).toBe("mips");
    expect(MIPS_THEME_DARK).toBe("mips-dark");
  });

  it("includes all required directives", () => {
    const required = [
      ".data",
      ".text",
      ".globl",
      ".global",
      ".align",
      ".word",
      ".byte",
      ".half",
      ".space",
      ".asciiz",
      ".ascii",
    ];
    for (const d of required) {
      expect(directives).toContain(d);
    }
  });

  it("includes all required registers (named and numbered $0-$31)", () => {
    const requiredNamed = [
      "$zero",
      "$at",
      "$v0",
      "$v1",
      "$a0",
      "$a1",
      "$a2",
      "$a3",
      "$t0",
      "$t9",
      "$s0",
      "$s7",
      "$gp",
      "$sp",
      "$fp",
      "$ra",
    ];
    for (const r of requiredNamed) {
      expect(registers).toContain(r);
    }
    for (let i = 0; i <= 31; i++) {
      expect(registers).toContain(`$${i}`);
    }
  });

  it("includes all required instructions", () => {
    const required = [
      "add",
      "addi",
      "addu",
      "addiu",
      "sub",
      "subu",
      "and",
      "andi",
      "or",
      "ori",
      "xor",
      "xori",
      "nor",
      "sll",
      "srl",
      "sra",
      "sllv",
      "srlv",
      "srav",
      "slt",
      "slti",
      "sltu",
      "sltiu",
      "lw",
      "sw",
      "lb",
      "lbu",
      "sb",
      "lh",
      "lhu",
      "sh",
      "lui",
      "beq",
      "bne",
      "blez",
      "bgtz",
      "bltz",
      "bgez",
      "j",
      "jal",
      "jr",
      "jalr",
      "mult",
      "multu",
      "div",
      "divu",
      "mul",
      "rem",
      "mfhi",
      "mflo",
      "mthi",
      "mtlo",
      "syscall",
      "nop",
    ];
    for (const inst of required) {
      expect(instructions).toContain(inst);
    }
  });

  it("includes all required pseudo-instructions", () => {
    const required = [
      "li",
      "la",
      "move",
      "blt",
      "bgt",
      "ble",
      "bge",
      "beqz",
      "bnez",
      "not",
      "neg",
      "abs",
    ];
    for (const pseudo of required) {
      expect(pseudoInstructions).toContain(pseudo);
    }
  });
});
