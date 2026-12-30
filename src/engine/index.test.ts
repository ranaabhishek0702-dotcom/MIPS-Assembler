import { describe, it, expect } from "vitest";
import {
  Assembler,
  createSession,
  MAX_HISTORY,
  REGISTER_MAP,
  runProgram,
} from "./index";
import { DEFAULT_MIPS_CODE, MIPS_EXAMPLES } from "@/lib/examples";
import {
  instructions as languageInstructions,
  pseudoInstructions as languagePseudos,
} from "@/lib/mipsLanguage";

describe("MIPS Assembler binary encoding", () => {
  it("assembles addi $t0, $zero, 5 to 0x20080005", () => {
    const program = new Assembler("addi $t0, $zero, 5").assemble();
    expect(program.instructions).toHaveLength(1);
    expect(program.instructions[0].encoded).toBe(0x20080005);
  });

  it("encodes R-type, I-type, J-type, and syscall instructions accurately", () => {
    const src = `
.text
main:
    add $t0, $t1, $t2
    sub $t3, $t4, $t5
    j main
    syscall
    nop
`;
    const program = new Assembler(src).assemble();
    expect(program.instructions[0].encoded).toBe(0x012a4020); // add $t0, $t1, $t2
    expect(program.instructions[1].encoded).toBe(0x018d5822); // sub $t3, $t4, $t5
    expect(program.instructions[2].encoded).toBe(
      ((0x02 << 26) | ((0x00400000 >>> 2) & 0x03ffffff)) >>> 0
    ); // j main
    expect(program.instructions[3].encoded).toBe(0x0000000c); // syscall
    expect(program.instructions[4].encoded).toBe(0x00000000); // nop
  });

  it("expands pseudo-instructions into real MIPS instructions", () => {
    const src = `
.data
val: .word 42
.text
main:
    li $t0, 5
    li $t1, 0x12345678
    la $t2, val
    move $t3, $t0
    not $t4, $t0
    neg $t5, $t0
    abs $t6, $t5
    blt $t0, $t1, done
    bgt $t1, $t0, done
    ble $t0, $t0, done
    bge $t0, $t0, done
done:
    li $v0, 10
    syscall
`;
    const program = new Assembler(src).assemble();
    const realSet = new Set(languageInstructions);
    for (const inst of program.instructions) {
      expect(realSet.has(inst.opcode)).toBe(true);
    }

    const session = createSession(src);
    const finalState = session.run();
    expect(finalState.error).toBeNull();
    expect(finalState.registers[REGISTER_MAP.$t0]).toBe(5);
    expect(finalState.registers[REGISTER_MAP.$t1]).toBe(0x12345678);
    expect(finalState.registers[REGISTER_MAP.$t2]).toBe(0x10010000);
    expect(finalState.registers[REGISTER_MAP.$t3]).toBe(5);
    expect(finalState.registers[REGISTER_MAP.$t4]).toBe(~5);
    expect(finalState.registers[REGISTER_MAP.$t5]).toBe(-5);
    expect(finalState.registers[REGISTER_MAP.$t6]).toBe(5);
  });

  it("supports every mnemonic listed in mipsLanguage.ts", () => {
    const sample = `
.data
str: .asciiz "hi"
raw: .ascii "ab"
w:   .word 1, 2
h:   .half 3, 4
b:   .byte 5, 6
sp:  .space 8
.align 2

.text
.globl main
.global main
main:
    add $t0, $t1, $t2
    addi $t0, $t1, -4
    addu $t0, $t1, $t2
    addiu $t0, $t1, 4
    sub $t0, $t1, $t2
    subu $t0, $t1, $t2
    and $t0, $t1, $t2
    andi $t0, $t1, 0xff
    or $t0, $t1, $t2
    ori $t0, $t1, 0xff
    xor $t0, $t1, $t2
    xori $t0, $t1, 0xff
    nor $t0, $t1, $t2
    sll $t0, $t1, 2
    srl $t0, $t1, 2
    sra $t0, $t1, 2
    sllv $t0, $t1, $t2
    srlv $t0, $t1, $t2
    srav $t0, $t1, $t2
    slt $t0, $t1, $t2
    slti $t0, $t1, 10
    sltu $t0, $t1, $t2
    sltiu $t0, $t1, 10
    lui $t0, 0x1001
    lw $t1, 0($t0)
    sw $t1, 0($t0)
    lh $t1, 0($t0)
    lhu $t1, 0($t0)
    sh $t1, 0($t0)
    lb $t1, 0($t0)
    lbu $t1, 0($t0)
    sb $t1, 0($t0)
    beq $t0, $t0, next
    bne $t0, $t1, next
    blez $zero, next
    bgtz $t0, next
    bltz $t0, next
    bgez $t0, next
    beqz $t0, next
    bnez $t0, next
    j next
    jal helper
    mult $t0, $t1
    multu $t0, $t1
    div $t0, $t1
    divu $t0, $t1
    mul $t0, $t1, $t2
    rem $t0, $t1, $t2
    mfhi $t2
    mflo $t3
    mthi $t2
    mtlo $t3
    nop
    li $t0, 1
    la $t1, str
    move $t2, $t0
    blt $t0, $t1, next
    bgt $t1, $t0, next
    ble $t0, $t1, next
    bge $t1, $t0, next
    not $t3, $t0
    neg $t4, $t0
    abs $t5, $t4
next:
    la $t6, helper
    jalr $t6
    li $v0, 10
    syscall
helper:
    jr $ra
`;
    const program = new Assembler(sample).assemble();
    expect(program.instructions.length).toBeGreaterThan(0);

    // Ensure every instruction and pseudo in mipsLanguage.ts appears in our test sample
    for (const mnemonic of [...languageInstructions, ...languagePseudos]) {
      expect(sample).toMatch(new RegExp(`\\b${mnemonic}\\b`));
    }
  });

  it("supports numbered registers $0-$31", () => {
    const code = `
.text
main:
    addi $8, $0, 21
    addi $9, $0, 21
    add $4, $8, $9
    addi $2, $0, 1
    syscall
    addi $2, $0, 10
    syscall
`;
    const res = runProgram(code);
    expect(res.error).toBeNull();
    expect(res.output).toBe("42");
  });

  it("handles lw/sw with label even across 0x8000 signed boundary", () => {
    const code = `
.data
pad: .space 32768
num: .word 777
.text
main:
    lw $a0, num
    li $v0, 1
    syscall
    li $v0, 10
    syscall
`;
    const res = runProgram(code);
    expect(res.error).toBeNull();
    expect(res.output).toBe("777");
  });
});

describe("MIPS Examples acceptance tests", () => {
  it("Hello World prints 'Hello, World!\\n'", () => {
    const ex = MIPS_EXAMPLES.find((e) => e.id === "hello-world")!;
    const res = runProgram(ex.code);
    expect(res.error).toBeNull();
    expect(res.output).toBe("Hello, World!\n");
  });

  it("Sum 1 to N prints visible sum (55)", () => {
    const ex = MIPS_EXAMPLES.find((e) => e.id === "sum-1-to-n")!;
    const res = runProgram(ex.code);
    expect(res.error).toBeNull();
    expect(res.output).toBe("Sum from 1 to 10:\n55");
  });

  it("Factorial returns $v0 = 120 from fact(5) and prints '120'", () => {
    const ex = MIPS_EXAMPLES.find((e) => e.id === "factorial")!;
    const session = createSession(ex.code);

    // Pause right after `jal fact` returns (line 7: `move $s0, $v0`)
    session.setBreakpoints([7]);
    const atReturn = session.run();
    expect(atReturn.hitBreakpoint).toBe(true);
    expect(atReturn.registers[REGISTER_MAP.$v0]).toBe(120);

    // Run to exit
    const done = session.run();
    expect(done.error).toBeNull();
    expect(done.output).toBe("120");
    expect(done.registers[REGISTER_MAP.$s0]).toBe(120);
  });

  it("Array Loop ends with $t3 = 150 and prints '150'", () => {
    const ex = MIPS_EXAMPLES.find((e) => e.id === "array-loop")!;
    const session = createSession(ex.code);
    const done = session.run();
    expect(done.error).toBeNull();
    expect(done.output).toBe("150");
    expect(done.registers[REGISTER_MAP.$t3]).toBe(150);
  });

  it("Read Integer example reads from stdin and prints the number", () => {
    const ex = MIPS_EXAMPLES.find((e) => e.id === "read-int")!;
    const res = runProgram(ex.code, "42\n");
    expect(res.error).toBeNull();
    expect(res.output).toBe("You entered: 42\n");
  });
});

describe("Syscalls and line-by-line stdin", () => {
  it("reads multiple integers line by line and prints their sum", () => {
    const code = `
.text
main:
    li $v0, 5
    syscall
    move $t0, $v0
    li $v0, 5
    syscall
    add $a0, $t0, $v0
    li $v0, 1
    syscall
    li $v0, 10
    syscall
`;
    const res = runProgram(code, "42\n58\n");
    expect(res.error).toBeNull();
    expect(res.output).toBe("100");
  });

  it("errors clearly when read int runs out of stdin", () => {
    const code = `
.text
main:
    li $v0, 5
    syscall
    li $v0, 10
    syscall
`;
    const res = runProgram(code, "");
    expect(res.error).toMatch(/end of input/i);
    expect(res.error).toContain("line 5");
    expect(res.errorLine).toBe(5);
  });

  it("reads string line by line with syscall 8 and errors on EOF", () => {
    const code = `
.data
buf: .space 32
.text
main:
    li $v0, 8
    la $a0, buf
    li $a1, 32
    syscall
    li $v0, 4
    la $a0, buf
    syscall
    li $v0, 10
    syscall
`;
    const ok = runProgram(code, "Assembly Rocks!\n");
    expect(ok.error).toBeNull();
    expect(ok.output).toBe("Assembly Rocks!\n");

    const eof = runProgram(code, "");
    expect(eof.error).toMatch(/end of input/i);
    expect(eof.errorLine).toBe(9);
  });
});

describe("Actionable errors with exact line numbers", () => {
  it("reports empty source", () => {
    const res = runProgram("", "");
    expect(res.error).toContain("No MIPS code provided");
  });

  it("reports unknown instruction with line number", () => {
    const code = `.text\nmain:\n    bogus $t0, $t1\n`;
    const res = runProgram(code);
    expect(res.error).toMatch(/unknown instruction 'bogus'/i);
    expect(res.error).toContain("line 3");
    expect(res.errorLine).toBe(3);
  });

  it("reports bad register with line number", () => {
    const code = `.text\nmain:\n    add $t0, $t99, $zero\n`;
    const res = runProgram(code);
    expect(res.error).toMatch(/invalid register '\$t99'/i);
    expect(res.error).toContain("line 3");
    expect(res.errorLine).toBe(3);
  });

  it("reports undefined label with line number", () => {
    const code = `.text\nmain:\n    nop\n    j missing_label\n`;
    const res = runProgram(code);
    expect(res.error).toMatch(/undefined label 'missing_label'/i);
    expect(res.error).toContain("line 4");
    expect(res.errorLine).toBe(4);
  });

  it("reports duplicate label with line number", () => {
    const code = `.text\nloop:\n    nop\nloop:\n    nop\n`;
    const res = runProgram(code);
    expect(res.error).toMatch(/duplicate label 'loop'/i);
    expect(res.error).toContain("line 4");
    expect(res.errorLine).toBe(4);
  });

  it("reports missing operand with line number", () => {
    const code = `.text\nmain:\n    add $t0, $t1\n`;
    const res = runProgram(code);
    expect(res.error).toMatch(/missing operand/i);
    expect(res.error).toContain("line 3");
    expect(res.errorLine).toBe(3);
  });

  it("reports immediate out of range with line number", () => {
    const codeSigned = `.text\nmain:\n    addi $t0, $zero, 40000\n`;
    const res1 = runProgram(codeSigned);
    expect(res1.error).toMatch(/immediate out of range/i);
    expect(res1.error).toContain("line 3");
    expect(res1.errorLine).toBe(3);

    const codeShift = `.text\nmain:\n    sll $t0, $t1, 32\n`;
    const res2 = runProgram(codeShift);
    expect(res2.error).toMatch(/immediate out of range/i);
    expect(res2.error).toContain("line 3");
    expect(res2.errorLine).toBe(3);
  });

  it("reports unterminated string with line number", () => {
    const code = `.data\nmsg: .asciiz "hello world\n.text\nmain:\n    li $v0, 10\n    syscall\n`;
    const res = runProgram(code);
    expect(res.error).toMatch(/unterminated string/i);
    expect(res.error).toContain("line 2");
    expect(res.errorLine).toBe(2);
  });

  it("reports missing exit syscall at end of program", () => {
    const code = `.text\nmain:\n    addi $t0, $zero, 1\n    addi $t1, $zero, 2\n`;
    const res = runProgram(code);
    expect(res.error).toMatch(/without exit syscall/i);
    expect(res.error).toContain("line 4");
    expect(res.errorLine).toBe(4);
  });

  it("stops infinite loop with 'step limit reached at line N'", () => {
    const code = `.text\nmain:\n    addi $t0, $t0, 1\n    j main\n`;
    const res = runProgram(code);
    expect(res.error).toMatch(/step limit reached at line [34]/);
    expect(res.errorLine).toBeGreaterThanOrEqual(3);
  });

  it("reports division by zero gracefully", () => {
    const code = `.text\nmain:\n    li $t0, 10\n    li $t1, 0\n    div $t0, $t1\n    li $v0, 10\n    syscall\n`;
    const res = runProgram(code);
    expect(res.error).toMatch(/division by zero/i);
    expect(res.errorLine).toBe(5);
  });
});

describe("Stepping session API", () => {
  it("supports step, stepBack, reset, and tracks changed registers", () => {
    const code = `
.text
main:
    addi $t0, $zero, 5
    addi $t1, $t0, 7
    li $v0, 10
    syscall
`;
    const session = createSession(code);
    const s0 = session.getState();
    expect(s0.currentLine).toBe(4);
    expect(s0.pc).toBe(0x00400000);
    expect(s0.canStepBack).toBe(false);

    const s1 = session.step();
    expect(s1.registers[REGISTER_MAP.$t0]).toBe(5);
    expect(s1.changedRegisters).toEqual([REGISTER_MAP.$t0]);
    expect(s1.currentLine).toBe(5);
    expect(s1.canStepBack).toBe(true);

    const s2 = session.step();
    expect(s2.registers[REGISTER_MAP.$t1]).toBe(12);
    expect(s2.changedRegisters).toEqual([REGISTER_MAP.$t1]);

    const back1 = session.stepBack();
    expect(back1.registers[REGISTER_MAP.$t1]).toBe(0);
    expect(back1.registers[REGISTER_MAP.$t0]).toBe(5);
    expect(back1.currentLine).toBe(5);

    const resetState = session.reset();
    expect(resetState.registers[REGISTER_MAP.$t0]).toBe(0);
    expect(resetState.pc).toBe(0x00400000);
    expect(resetState.canStepBack).toBe(false);
    expect(resetState.currentLine).toBe(4);
  });

  it("reverts memory writes on stepBack", () => {
    const code = `
.data
val: .word 0
.text
main:
    la $t0, val
    li $t1, 99
    sw $t1, 0($t0)
    li $v0, 10
    syscall
`;
    const session = createSession(code);
    session.step(); // lui
    session.step(); // ori
    session.step(); // li $t1, 99
    expect(session.getState().memory.readWord(0x10010000)).toBe(0);

    session.step(); // sw
    expect(session.getState().memory.readWord(0x10010000)).toBe(99);

    session.stepBack(); // undo sw
    expect(session.getState().memory.readWord(0x10010000)).toBe(0);
  });

  it("bounds undo history to MAX_HISTORY steps", () => {
    const code = `
.text
main:
    li $t0, 0
loop:
    addi $t0, $t0, 1
    j loop
`;
    const session = createSession(code);
    const totalSteps = MAX_HISTORY + 50;
    for (let i = 0; i < totalSteps; i++) {
      session.step();
    }
    let undone = 0;
    while (session.getState().canStepBack) {
      session.stepBack();
      undone++;
    }
    expect(undone).toBe(MAX_HISTORY);
  });

  it("supports breakpoints during run()", () => {
    const code = `
.text
main:
    addi $t0, $zero, 1
    addi $t0, $t0, 1
    addi $t0, $t0, 1
    li $v0, 10
    syscall
`;
    const session = createSession(code, "", [5]);
    const bp1 = session.run();
    expect(bp1.hitBreakpoint).toBe(true);
    expect(bp1.currentLine).toBe(5);
    expect(bp1.registers[REGISTER_MAP.$t0]).toBe(1);

    const end = session.run();
    expect(end.hitBreakpoint).toBe(false);
    expect(end.halted).toBe(true);
    expect(end.registers[REGISTER_MAP.$t0]).toBe(3);
  });
});

describe("Branches with a constant operand", () => {
  // $t1 holds the result: 1 when the branch is taken, 0 when it is not.
  const branchResult = (probe: string, setup: string): number => {
    const code = `
.text
.globl main
main:
    li $t1, 0
${setup}
${probe}
    j done
taken:
    li $t1, 1
done:
    li $v0, 10
    syscall
`;
    const state = createSession(code).run();
    expect(state.error).toBeNull();
    return state.registers[REGISTER_MAP.$t1];
  };

  it("accepts a constant as the second operand of beq and bne", () => {
    expect(branchResult("    beq $t0, 5, taken", "    li $t0, 5")).toBe(1);
    expect(branchResult("    beq $t0, 5, taken", "    li $t0, 4")).toBe(0);
    expect(branchResult("    bne $t0, 5, taken", "    li $t0, 5")).toBe(0);
    expect(branchResult("    bne $t0, 5, taken", "    li $t0, 6")).toBe(1);
  });

  it("accepts a constant in either operand position", () => {
    expect(branchResult("    beq 3, $t0, taken", "    li $t0, 3")).toBe(1);
    expect(branchResult("    beq 3, $t0, taken", "    li $t0, 4")).toBe(0);
  });

  it("accepts a constant with blt, bgt, ble and bge", () => {
    expect(branchResult("    blt $t0, 5, taken", "    li $t0, 3")).toBe(1);
    expect(branchResult("    blt $t0, 5, taken", "    li $t0, 7")).toBe(0);
    expect(branchResult("    bgt $t0, 5, taken", "    li $t0, 7")).toBe(1);
    expect(branchResult("    bgt $t0, 5, taken", "    li $t0, 3")).toBe(0);
    expect(branchResult("    ble $t0, 3, taken", "    li $t0, 3")).toBe(1);
    expect(branchResult("    ble $t0, 3, taken", "    li $t0, 4")).toBe(0);
    expect(branchResult("    bge $t0, 3, taken", "    li $t0, 3")).toBe(1);
    expect(branchResult("    bge $t0, 3, taken", "    li $t0, 2")).toBe(0);
    expect(branchResult("    blt 3, $t0, taken", "    li $t0, 7")).toBe(1);
  });

  it("materialises a constant that does not fit in 16 bits", () => {
    expect(
      branchResult("    beq $t0, 100000, taken", "    li $t0, 100000")
    ).toBe(1);
    expect(
      branchResult("    beq $t0, -100000, taken", "    li $t0, -100000")
    ).toBe(1);
  });

  it("expands the constant into $at and emits only real instructions", () => {
    const program = new Assembler(`
.text
main:
    beq $t0, 5, done
done:
    nop
`).assemble();
    expect(program.instructions.map((i) => i.opcode)).toEqual([
      "addiu",
      "beq",
      "nop",
    ]);
    expect(program.instructions[0].operands[0]).toEqual({
      type: "reg",
      reg: REGISTER_MAP.$at,
    });
  });

  it("still rejects operands that are not registers, constants or labels", () => {
    expect(() =>
      new Assembler("beq $t0, $t1, 5").assemble()
    ).toThrow(/Expected label operand #3/);
    expect(() =>
      new Assembler("add $t0, 5, $t1").assemble()
    ).toThrow(/Expected register operand #2/);
    expect(() =>
      new Assembler("beq 1, 2, main\nmain:").assemble()
    ).toThrow(/cannot be constants/);
  });
});

describe("mul and rem", () => {
  const runWith = (body: string) => {
    const code = `
.text
.globl main
main:
${body}
    li $v0, 10
    syscall
`;
    const state = createSession(code).run();
    expect(state.error).toBeNull();
    return state.registers;
  };

  it("multiplies with the three-operand form", () => {
    const regs = runWith(`
    li $t0, 6
    li $t1, 7
    mul $t2, $t0, $t1`);
    expect(regs[REGISTER_MAP.$t2]).toBe(42);
  });

  it("accepts a constant third operand", () => {
    const regs = runWith(`
    li $t0, 6
    mul $t2, $t0, 5`);
    expect(regs[REGISTER_MAP.$t2]).toBe(30);
  });

  it("keeps the low 32 bits of a large product", () => {
    const regs = runWith(`
    li $t0, 100000
    li $t1, 100000
    mul $t2, $t0, $t1`);
    expect(regs[REGISTER_MAP.$t2]).toBe(Math.imul(100000, 100000));
  });

  it("computes the remainder with the sign of the dividend", () => {
    expect(
      runWith(`
    li $t0, 17
    li $t1, 5
    rem $t2, $t0, $t1`)[REGISTER_MAP.$t2]
    ).toBe(2);
    expect(
      runWith(`
    li $t0, -17
    li $t1, 5
    rem $t2, $t0, $t1`)[REGISTER_MAP.$t2]
    ).toBe(-2);
  });

  it("expands into mult/mflo and div/mfhi", () => {
    const program = new Assembler(`
.text
main:
    mul $t0, $t1, $t2
    rem $t3, $t1, $t2
`).assemble();
    expect(program.instructions.map((i) => i.opcode)).toEqual([
      "mult",
      "mflo",
      "div",
      "mfhi",
    ]);
  });

  it("still reports a register operand it cannot use", () => {
    expect(() => new Assembler("mul $t0, $t1").assemble()).toThrow(
      /Missing operand for 'mul'/
    );
  });
});

describe("Starter template", () => {
  it("runs cleanly and prints a message", () => {
    const state = createSession(DEFAULT_MIPS_CODE).run();
    expect(state.error).toBeNull();
    expect(state.output).toBe("Hello from MIPS!\n");
    expect(state.halted).toBe(true);
  });

  it("assembles to real instructions only", () => {
    const program = new Assembler(DEFAULT_MIPS_CODE).assemble();
    const realSet = new Set(languageInstructions);
    for (const inst of program.instructions) {
      expect(realSet.has(inst.opcode)).toBe(true);
    }
  });
});
