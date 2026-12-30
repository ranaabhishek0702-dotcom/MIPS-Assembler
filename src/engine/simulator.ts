import { Memory } from "./memory";
import {
  AssembledInstruction,
  AssembledProgram,
  EngineError,
  RunResult,
} from "./types";

export const DEFAULT_MAX_STEPS = 1_000_000;
export const STACK_POINTER_INIT = 0x7ffffffc;
export const GLOBAL_POINTER_INIT = 0x10008000;
export const HEAP_POINTER_INIT = 0x10040000;

export interface StepDelta {
  prevPc: number;
  prevHi: number;
  prevLo: number;
  prevStdoutLength: number;
  prevStdinLineIndex: number;
  prevHalted: boolean;
  prevError: string | null;
  prevErrorLine: number | null;
  prevStepsExecuted: number;
  prevHeapPointer: number;
  prevLastExecutedLine: number;
  regChange: { index: number; prevValue: number } | null;
  memChanges: Array<{ address: number; prevByte: number }>;
  changedRegisters: number[];
  changedHi: boolean;
  changedLo: boolean;
}

export class Simulator {
  public registers: Int32Array = new Int32Array(32);
  public pc: number = 0;
  public hi: number = 0;
  public lo: number = 0;

  public memory: Memory = new Memory();
  public heapPointer: number = HEAP_POINTER_INIT;

  public stdout: string = "";
  public isHalted: boolean = false;
  public exitCode: number = 0;
  public stepsExecuted: number = 0;
  public error: string | null = null;
  public errorLine: number | null = null;
  public lastExecutedLine: number = 1;

  private stdinLines: string[] = [];
  private stdinHadTrailingNewline: boolean = false;
  private stdinLineIndex: number = 0;
  private activeDelta: StepDelta | null = null;

  constructor(
    public readonly program: AssembledProgram,
    stdin: string = ""
  ) {
    this.parseStdin(stdin);
    this.reset();
  }

  private parseStdin(stdin: string): void {
    if (stdin.length === 0) {
      this.stdinLines = [];
      this.stdinHadTrailingNewline = false;
      return;
    }
    const normalized = stdin.replace(/\r\n/g, "\n");
    this.stdinHadTrailingNewline = normalized.endsWith("\n");
    const split = normalized.split("\n");
    if (this.stdinHadTrailingNewline) {
      split.pop();
    }
    this.stdinLines = split;
  }

  reset(): void {
    this.registers.fill(0);
    this.registers[28] = GLOBAL_POINTER_INIT; // $gp
    this.registers[29] = STACK_POINTER_INIT; // $sp
    this.registers[30] = STACK_POINTER_INIT; // $fp
    this.pc = this.program.entryAddress >>> 0;
    this.hi = 0;
    this.lo = 0;
    this.isHalted = false;
    this.exitCode = 0;
    this.stepsExecuted = 0;
    this.stdout = "";
    this.stdinLineIndex = 0;
    this.error = null;
    this.errorLine = null;
    this.lastExecutedLine =
      this.getCurrentLine() ?? this.program.lastLineNumber;

    this.memory.reset();
    this.memory.loadDataEntries(this.program.dataEntries);

    // Also load encoded machine code into the text segment so memory viewer can inspect .text
    for (const inst of this.program.instructions) {
      this.memory.writeWord(inst.address, inst.encoded >>> 0);
    }

    let maxData = HEAP_POINTER_INIT;
    for (const d of this.program.dataEntries) {
      const endAddr = d.address + d.bytes.length;
      if (endAddr > maxData) {
        maxData = endAddr;
      }
    }
    this.heapPointer = (maxData + 3) & ~3;
  }

  getCurrentLine(): number | null {
    if (this.isHalted) return null;
    const inst = this.program.instructionMap.get(this.pc >>> 0);
    return inst ? inst.lineNumber : null;
  }

  getReg(index: number): number {
    if (index === 0) return 0;
    return this.registers[index] | 0;
  }

  setReg(index: number, val: number): void {
    if (index === 0) return;
    const next = val | 0;
    if (this.activeDelta && this.activeDelta.regChange === null) {
      const prev = this.registers[index] | 0;
      if (prev !== next) {
        this.activeDelta.regChange = { index, prevValue: prev };
        this.activeDelta.changedRegisters = [index];
      }
    }
    this.registers[index] = next;
  }

  private writeByteTracked(address: number, value: number): void {
    const addr = address >>> 0;
    if (this.activeDelta) {
      const prevByte = this.memory.readByteUnsigned(addr);
      this.activeDelta.memChanges.push({ address: addr, prevByte });
    }
    this.memory.writeByte(addr, value);
  }

  private writeHalfTracked(address: number, value: number): void {
    if ((address & 1) !== 0) {
      throw new Error(
        `Unaligned half-word write at address 0x${(address >>> 0).toString(16).padStart(8, "0")}`
      );
    }
    this.writeByteTracked(address, value & 0xff);
    this.writeByteTracked(address + 1, (value >> 8) & 0xff);
  }

  private writeWordTracked(address: number, value: number): void {
    if ((address & 3) !== 0) {
      throw new Error(
        `Unaligned word write at address 0x${(address >>> 0).toString(16).padStart(8, "0")}`
      );
    }
    this.writeByteTracked(address, value & 0xff);
    this.writeByteTracked(address + 1, (value >> 8) & 0xff);
    this.writeByteTracked(address + 2, (value >> 16) & 0xff);
    this.writeByteTracked(address + 3, (value >> 24) & 0xff);
  }

  /**
   * Executes one instruction, optionally capturing a compact StepDelta for undo.
   * Returns true if the simulator can continue stepping.
   */
  step(captureDelta: boolean = false): {
    continued: boolean;
    delta: StepDelta | null;
  } {
    if (this.isHalted) {
      return { continued: false, delta: null };
    }

    const inst = this.program.instructionMap.get(this.pc >>> 0);
    if (!inst) {
      this.isHalted = true;
      const line = this.lastExecutedLine || this.program.lastLineNumber;
      const msg = `Program reached end without exit syscall (li $v0, 10; syscall) at line ${line}`;
      this.error = msg;
      this.errorLine = line;
      throw new EngineError(msg, line, "runtime");
    }

    const delta: StepDelta | null = captureDelta
      ? {
          prevPc: this.pc,
          prevHi: this.hi,
          prevLo: this.lo,
          prevStdoutLength: this.stdout.length,
          prevStdinLineIndex: this.stdinLineIndex,
          prevHalted: this.isHalted,
          prevError: this.error,
          prevErrorLine: this.errorLine,
          prevStepsExecuted: this.stepsExecuted,
          prevHeapPointer: this.heapPointer,
          prevLastExecutedLine: this.lastExecutedLine,
          regChange: null,
          memChanges: [],
          changedRegisters: [],
          changedHi: false,
          changedLo: false,
        }
      : null;

    this.activeDelta = delta;
    const currentPc = this.pc >>> 0;
    this.pc = (currentPc + 4) >>> 0;
    this.stepsExecuted++;
    this.lastExecutedLine = inst.lineNumber;

    try {
      this.executeInstruction(inst);
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      const formatted = `Runtime error at line ${inst.lineNumber} [PC: 0x${currentPc.toString(16).padStart(8, "0")}]: ${rawMsg}`;
      this.error = formatted;
      this.errorLine = inst.lineNumber;
      this.isHalted = true;
      this.activeDelta = null;
      throw new EngineError(formatted, inst.lineNumber, "runtime");
    }

    if (delta) {
      delta.changedHi = delta.prevHi !== this.hi;
      delta.changedLo = delta.prevLo !== this.lo;
    }
    this.activeDelta = null;

    return { continued: !this.isHalted, delta };
  }

  revert(delta: StepDelta): void {
    this.pc = delta.prevPc >>> 0;
    this.hi = delta.prevHi;
    this.lo = delta.prevLo;
    this.stdout = this.stdout.slice(0, delta.prevStdoutLength);
    this.stdinLineIndex = delta.prevStdinLineIndex;
    this.isHalted = delta.prevHalted;
    this.error = delta.prevError;
    this.errorLine = delta.prevErrorLine;
    this.stepsExecuted = delta.prevStepsExecuted;
    this.heapPointer = delta.prevHeapPointer;
    this.lastExecutedLine = delta.prevLastExecutedLine;

    if (delta.regChange !== null) {
      this.registers[delta.regChange.index] = delta.regChange.prevValue;
    }
    // Revert memory bytes in reverse order
    for (let i = delta.memChanges.length - 1; i >= 0; i--) {
      const c = delta.memChanges[i];
      this.memory.writeByte(c.address, c.prevByte);
    }
  }

  run(maxSteps: number = DEFAULT_MAX_STEPS): RunResult {
    try {
      while (!this.isHalted && this.stepsExecuted < maxSteps) {
        this.step(false);
      }

      if (this.stepsExecuted >= maxSteps && !this.isHalted) {
        const line = this.getCurrentLine() ?? this.lastExecutedLine;
        const msg = `step limit reached at line ${line} (max ${maxSteps.toLocaleString()} steps)`;
        this.error = msg;
        this.errorLine = line;
        this.isHalted = true;
        return {
          output: this.stdout,
          error: msg,
          errorLine: line,
          stepsExecuted: this.stepsExecuted,
          exitCode: this.exitCode,
        };
      }

      return {
        output: this.stdout,
        error: null,
        errorLine: null,
        stepsExecuted: this.stepsExecuted,
        exitCode: this.exitCode,
      };
    } catch (err: unknown) {
      if (err instanceof EngineError) {
        return {
          output: this.stdout,
          error: err.message,
          errorLine: err.line,
          stepsExecuted: this.stepsExecuted,
          exitCode: this.exitCode,
        };
      }
      const msg = err instanceof Error ? err.message : String(err);
      return {
        output: this.stdout,
        error: msg,
        errorLine: this.errorLine,
        stepsExecuted: this.stepsExecuted,
        exitCode: this.exitCode,
      };
    }
  }

  private executeInstruction(inst: AssembledInstruction): void {
    const op = inst.opcode;
    const ops = inst.operands;

    switch (op) {
      // Arithmetic & Logic (3 registers)
      case "add":
      case "addu": {
        const rd = this.getRegIndex(ops[0]);
        const rs = this.getReg(this.getRegIndex(ops[1]));
        const rt = this.getReg(this.getRegIndex(ops[2]));
        this.setReg(rd, rs + rt);
        break;
      }
      case "sub":
      case "subu": {
        const rd = this.getRegIndex(ops[0]);
        const rs = this.getReg(this.getRegIndex(ops[1]));
        const rt = this.getReg(this.getRegIndex(ops[2]));
        this.setReg(rd, rs - rt);
        break;
      }
      case "and": {
        const rd = this.getRegIndex(ops[0]);
        const rs = this.getReg(this.getRegIndex(ops[1]));
        const rt = this.getReg(this.getRegIndex(ops[2]));
        this.setReg(rd, rs & rt);
        break;
      }
      case "or": {
        const rd = this.getRegIndex(ops[0]);
        const rs = this.getReg(this.getRegIndex(ops[1]));
        const rt = this.getReg(this.getRegIndex(ops[2]));
        this.setReg(rd, rs | rt);
        break;
      }
      case "xor": {
        const rd = this.getRegIndex(ops[0]);
        const rs = this.getReg(this.getRegIndex(ops[1]));
        const rt = this.getReg(this.getRegIndex(ops[2]));
        this.setReg(rd, rs ^ rt);
        break;
      }
      case "nor": {
        const rd = this.getRegIndex(ops[0]);
        const rs = this.getReg(this.getRegIndex(ops[1]));
        const rt = this.getReg(this.getRegIndex(ops[2]));
        this.setReg(rd, ~(rs | rt));
        break;
      }
      case "slt": {
        const rd = this.getRegIndex(ops[0]);
        const rs = this.getReg(this.getRegIndex(ops[1]));
        const rt = this.getReg(this.getRegIndex(ops[2]));
        this.setReg(rd, rs < rt ? 1 : 0);
        break;
      }
      case "sltu": {
        const rd = this.getRegIndex(ops[0]);
        const rs = this.getReg(this.getRegIndex(ops[1])) >>> 0;
        const rt = this.getReg(this.getRegIndex(ops[2])) >>> 0;
        this.setReg(rd, rs < rt ? 1 : 0);
        break;
      }

      // Shifts
      case "sll": {
        const rd = this.getRegIndex(ops[0]);
        const rt = this.getReg(this.getRegIndex(ops[1]));
        const shamt = this.getImmediate(ops[2]) & 0x1f;
        this.setReg(rd, rt << shamt);
        break;
      }
      case "srl": {
        const rd = this.getRegIndex(ops[0]);
        const rt = this.getReg(this.getRegIndex(ops[1]));
        const shamt = this.getImmediate(ops[2]) & 0x1f;
        this.setReg(rd, rt >>> shamt);
        break;
      }
      case "sra": {
        const rd = this.getRegIndex(ops[0]);
        const rt = this.getReg(this.getRegIndex(ops[1]));
        const shamt = this.getImmediate(ops[2]) & 0x1f;
        this.setReg(rd, rt >> shamt);
        break;
      }
      case "sllv": {
        const rd = this.getRegIndex(ops[0]);
        const rt = this.getReg(this.getRegIndex(ops[1]));
        const rs = this.getReg(this.getRegIndex(ops[2])) & 0x1f;
        this.setReg(rd, rt << rs);
        break;
      }
      case "srlv": {
        const rd = this.getRegIndex(ops[0]);
        const rt = this.getReg(this.getRegIndex(ops[1]));
        const rs = this.getReg(this.getRegIndex(ops[2])) & 0x1f;
        this.setReg(rd, rt >>> rs);
        break;
      }
      case "srav": {
        const rd = this.getRegIndex(ops[0]);
        const rt = this.getReg(this.getRegIndex(ops[1]));
        const rs = this.getReg(this.getRegIndex(ops[2])) & 0x1f;
        this.setReg(rd, rt >> rs);
        break;
      }

      // Multiply & Divide / HI & LO
      case "mult": {
        const rs = BigInt(this.getReg(this.getRegIndex(ops[0])));
        const rt = BigInt(this.getReg(this.getRegIndex(ops[1])));
        const prod = rs * rt;
        this.lo = Number(BigInt.asIntN(32, prod));
        this.hi = Number(BigInt.asIntN(32, prod >> BigInt(32)));
        break;
      }
      case "multu": {
        const rs = BigInt(this.getReg(this.getRegIndex(ops[0])) >>> 0);
        const rt = BigInt(this.getReg(this.getRegIndex(ops[1])) >>> 0);
        const prod = rs * rt;
        this.lo = Number(BigInt.asUintN(32, prod)) | 0;
        this.hi = Number(BigInt.asUintN(32, prod >> BigInt(32))) | 0;
        break;
      }
      case "div": {
        const rs = this.getReg(this.getRegIndex(ops[0]));
        const rt = this.getReg(this.getRegIndex(ops[1]));
        if (rt === 0) {
          throw new Error("Division by zero");
        }
        this.lo = Math.trunc(rs / rt);
        this.hi = rs % rt;
        break;
      }
      case "divu": {
        const rs = this.getReg(this.getRegIndex(ops[0])) >>> 0;
        const rt = this.getReg(this.getRegIndex(ops[1])) >>> 0;
        if (rt === 0) {
          throw new Error("Division by zero");
        }
        this.lo = Math.floor(rs / rt) | 0;
        this.hi = (rs % rt) | 0;
        break;
      }
      case "mfhi": {
        this.setReg(this.getRegIndex(ops[0]), this.hi);
        break;
      }
      case "mflo": {
        this.setReg(this.getRegIndex(ops[0]), this.lo);
        break;
      }
      case "mthi": {
        this.hi = this.getReg(this.getRegIndex(ops[0]));
        break;
      }
      case "mtlo": {
        this.lo = this.getReg(this.getRegIndex(ops[0]));
        break;
      }

      // Immediate Operations
      case "addi":
      case "addiu": {
        const rt = this.getRegIndex(ops[0]);
        const rs = this.getReg(this.getRegIndex(ops[1]));
        const imm = this.getImmediate(ops[2]);
        this.setReg(rt, rs + imm);
        break;
      }
      case "andi": {
        const rt = this.getRegIndex(ops[0]);
        const rs = this.getReg(this.getRegIndex(ops[1]));
        const imm = this.getImmediate(ops[2]) & 0xffff;
        this.setReg(rt, rs & imm);
        break;
      }
      case "ori": {
        const rt = this.getRegIndex(ops[0]);
        const rs = this.getReg(this.getRegIndex(ops[1]));
        const imm = this.getImmediate(ops[2]) & 0xffff;
        this.setReg(rt, rs | imm);
        break;
      }
      case "xori": {
        const rt = this.getRegIndex(ops[0]);
        const rs = this.getReg(this.getRegIndex(ops[1]));
        const imm = this.getImmediate(ops[2]) & 0xffff;
        this.setReg(rt, rs ^ imm);
        break;
      }
      case "lui": {
        const rt = this.getRegIndex(ops[0]);
        const imm = this.getImmediate(ops[1]);
        this.setReg(rt, imm << 16);
        break;
      }
      case "slti": {
        const rt = this.getRegIndex(ops[0]);
        const rs = this.getReg(this.getRegIndex(ops[1]));
        const imm = this.getImmediate(ops[2]);
        this.setReg(rt, rs < imm ? 1 : 0);
        break;
      }
      case "sltiu": {
        const rt = this.getRegIndex(ops[0]);
        const rs = this.getReg(this.getRegIndex(ops[1])) >>> 0;
        const imm = (this.getImmediate(ops[2]) | 0) >>> 0;
        this.setReg(rt, rs < imm ? 1 : 0);
        break;
      }

      case "nop": {
        break;
      }

      // Load & Store
      case "lw": {
        const rt = this.getRegIndex(ops[0]);
        const memAddr = this.getEffectiveAddress(ops[1]);
        this.setReg(rt, this.memory.readWord(memAddr));
        break;
      }
      case "lh": {
        const rt = this.getRegIndex(ops[0]);
        const memAddr = this.getEffectiveAddress(ops[1]);
        this.setReg(rt, this.memory.readHalf(memAddr, true));
        break;
      }
      case "lhu": {
        const rt = this.getRegIndex(ops[0]);
        const memAddr = this.getEffectiveAddress(ops[1]);
        this.setReg(rt, this.memory.readHalf(memAddr, false));
        break;
      }
      case "lb": {
        const rt = this.getRegIndex(ops[0]);
        const memAddr = this.getEffectiveAddress(ops[1]);
        this.setReg(rt, this.memory.readByte(memAddr));
        break;
      }
      case "lbu": {
        const rt = this.getRegIndex(ops[0]);
        const memAddr = this.getEffectiveAddress(ops[1]);
        this.setReg(rt, this.memory.readByteUnsigned(memAddr));
        break;
      }
      case "sw": {
        const rt = this.getReg(this.getRegIndex(ops[0]));
        const memAddr = this.getEffectiveAddress(ops[1]);
        this.writeWordTracked(memAddr, rt);
        break;
      }
      case "sh": {
        const rt = this.getReg(this.getRegIndex(ops[0]));
        const memAddr = this.getEffectiveAddress(ops[1]);
        this.writeHalfTracked(memAddr, rt);
        break;
      }
      case "sb": {
        const rt = this.getReg(this.getRegIndex(ops[0]));
        const memAddr = this.getEffectiveAddress(ops[1]);
        this.writeByteTracked(memAddr, rt);
        break;
      }

      // Branches
      case "beq": {
        const rs = this.getReg(this.getRegIndex(ops[0]));
        const rt = this.getReg(this.getRegIndex(ops[1]));
        const target = this.getImmediate(ops[2]) >>> 0;
        if (rs === rt) this.pc = target;
        break;
      }
      case "bne": {
        const rs = this.getReg(this.getRegIndex(ops[0]));
        const rt = this.getReg(this.getRegIndex(ops[1]));
        const target = this.getImmediate(ops[2]) >>> 0;
        if (rs !== rt) this.pc = target;
        break;
      }
      case "blez": {
        const rs = this.getReg(this.getRegIndex(ops[0]));
        const target = this.getImmediate(ops[1]) >>> 0;
        if (rs <= 0) this.pc = target;
        break;
      }
      case "bgtz": {
        const rs = this.getReg(this.getRegIndex(ops[0]));
        const target = this.getImmediate(ops[1]) >>> 0;
        if (rs > 0) this.pc = target;
        break;
      }
      case "bltz": {
        const rs = this.getReg(this.getRegIndex(ops[0]));
        const target = this.getImmediate(ops[1]) >>> 0;
        if (rs < 0) this.pc = target;
        break;
      }
      case "bgez": {
        const rs = this.getReg(this.getRegIndex(ops[0]));
        const target = this.getImmediate(ops[1]) >>> 0;
        if (rs >= 0) this.pc = target;
        break;
      }

      // Jumps
      case "j": {
        this.pc = this.getImmediate(ops[0]) >>> 0;
        break;
      }
      case "jal": {
        const target = this.getImmediate(ops[0]) >>> 0;
        this.setReg(31, this.pc | 0);
        this.pc = target;
        break;
      }
      case "jr": {
        this.pc = this.getReg(this.getRegIndex(ops[0])) >>> 0;
        break;
      }
      case "jalr": {
        let rdIndex = 31;
        let rsIndex: number;
        if (ops.length >= 2) {
          rdIndex = this.getRegIndex(ops[0]);
          rsIndex = this.getRegIndex(ops[1]);
        } else {
          rsIndex = this.getRegIndex(ops[0]);
        }
        const target = this.getReg(rsIndex) >>> 0;
        this.setReg(rdIndex, this.pc | 0);
        this.pc = target;
        break;
      }

      // System Calls
      case "syscall": {
        this.handleSyscall();
        break;
      }

      default:
        throw new Error(`Unsupported instruction opcode '${op}'`);
    }
  }

  private handleSyscall(): void {
    const code = this.getReg(2); // $v0

    switch (code) {
      case 1: {
        // Print Integer ($a0)
        this.stdout += this.getReg(4).toString();
        break;
      }
      case 4: {
        // Print String ($a0)
        const addr = this.getReg(4) >>> 0;
        this.stdout += this.memory.readString(addr);
        break;
      }
      case 5: {
        // Read Integer -> $v0 (line by line)
        const intVal = this.readIntLineFromStdin();
        this.setReg(2, intVal);
        break;
      }
      case 8: {
        // Read String ($a0 buffer, $a1 length) (line by line)
        const bufferAddr = this.getReg(4) >>> 0;
        const maxLen = this.getReg(5);
        if (maxLen <= 0) break;
        const line = this.readStringLineFromStdin(maxLen);
        for (let i = 0; i < line.length; i++) {
          this.writeByteTracked(bufferAddr + i, line.charCodeAt(i) & 0xff);
        }
        this.writeByteTracked(bufferAddr + line.length, 0);
        break;
      }
      case 9: {
        // sbrk ($a0 bytes) -> $v0
        const bytes = this.getReg(4);
        const currentHeap = this.heapPointer;
        this.heapPointer += bytes;
        this.setReg(2, currentHeap);
        break;
      }
      case 10: {
        // Exit
        this.isHalted = true;
        this.exitCode = 0;
        break;
      }
      case 11: {
        // Print Character ($a0)
        this.stdout += String.fromCharCode(this.getReg(4) & 0xff);
        break;
      }
      case 12: {
        // Read Character -> $v0
        if (this.stdinLineIndex >= this.stdinLines.length) {
          throw new Error("End of input reached while reading character");
        }
        const line = this.stdinLines[this.stdinLineIndex++];
        this.setReg(2, line.length > 0 ? line.charCodeAt(0) : 10);
        break;
      }
      case 17: {
        // Exit2 ($a0)
        this.isHalted = true;
        this.exitCode = this.getReg(4);
        break;
      }
      default:
        throw new Error(`Unsupported syscall code $v0 = ${code}`);
    }
  }

  private readIntLineFromStdin(): number {
    if (this.stdinLineIndex >= this.stdinLines.length) {
      throw new Error(
        "End of input (stdin) reached while reading integer (syscall 5)"
      );
    }
    const rawLine = this.stdinLines[this.stdinLineIndex++];
    const trimmed = rawLine.trim();
    if (!/^[+-]?\d+$/.test(trimmed)) {
      throw new Error(
        `Invalid integer input '${rawLine}' on input line ${this.stdinLineIndex} (syscall 5)`
      );
    }
    const parsed = parseInt(trimmed, 10);
    return parsed | 0;
  }

  private readStringLineFromStdin(maxLen: number): string {
    if (this.stdinLineIndex >= this.stdinLines.length) {
      throw new Error(
        "End of input (stdin) reached while reading string (syscall 8)"
      );
    }
    const isLastLine = this.stdinLineIndex === this.stdinLines.length - 1;
    let raw = this.stdinLines[this.stdinLineIndex++];
    if (!isLastLine || this.stdinHadTrailingNewline) {
      raw += "\n";
    }
    const limit = Math.max(0, maxLen - 1);
    return raw.slice(0, limit);
  }

  private getRegIndex(op: unknown): number {
    const operand = op as { type: string; reg?: number };
    if (!operand || operand.type !== "reg" || operand.reg === undefined) {
      throw new Error("Expected register operand");
    }
    return operand.reg;
  }

  private getImmediate(op: unknown): number {
    const operand = op as { type: string; value?: number };
    if (!operand || operand.type !== "imm" || operand.value === undefined) {
      throw new Error("Expected immediate operand");
    }
    return operand.value;
  }

  private getEffectiveAddress(op: unknown): number {
    const operand = op as { type: string; offset?: number; reg?: number };
    if (
      !operand ||
      operand.type !== "mem" ||
      operand.reg === undefined ||
      operand.offset === undefined
    ) {
      throw new Error("Expected memory operand");
    }
    const base = this.getReg(operand.reg);
    return (base + operand.offset) >>> 0;
  }
}
