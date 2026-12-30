export type RegisterName =
  | "$0"
  | "$1"
  | "$2"
  | "$3"
  | "$4"
  | "$5"
  | "$6"
  | "$7"
  | "$8"
  | "$9"
  | "$10"
  | "$11"
  | "$12"
  | "$13"
  | "$14"
  | "$15"
  | "$16"
  | "$17"
  | "$18"
  | "$19"
  | "$20"
  | "$21"
  | "$22"
  | "$23"
  | "$24"
  | "$25"
  | "$26"
  | "$27"
  | "$28"
  | "$29"
  | "$30"
  | "$31"
  | "$zero"
  | "$at"
  | "$v0"
  | "$v1"
  | "$a0"
  | "$a1"
  | "$a2"
  | "$a3"
  | "$t0"
  | "$t1"
  | "$t2"
  | "$t3"
  | "$t4"
  | "$t5"
  | "$t6"
  | "$t7"
  | "$t8"
  | "$t9"
  | "$s0"
  | "$s1"
  | "$s2"
  | "$s3"
  | "$s4"
  | "$s5"
  | "$s6"
  | "$s7"
  | "$k0"
  | "$k1"
  | "$gp"
  | "$sp"
  | "$fp"
  | "$s8"
  | "$ra";

export interface SourceLocation {
  line: number;
  column: number;
  sourceLine: string;
}

export type TokenType =
  | "DIRECTIVE"
  | "INSTRUCTION"
  | "REGISTER"
  | "IDENTIFIER"
  | "INTEGER"
  | "STRING"
  | "CHAR"
  | "COLON"
  | "COMMA"
  | "LPAREN"
  | "RPAREN"
  | "NEWLINE"
  | "EOF";

export interface Token {
  type: TokenType;
  value: string;
  line: number;
  column: number;
}

export type EngineErrorPhase = "lexer" | "assembler" | "runtime";

export class EngineError extends Error {
  public readonly line: number;
  public readonly column?: number;
  public readonly phase: EngineErrorPhase;

  constructor(
    message: string,
    line: number,
    phase: EngineErrorPhase,
    column?: number
  ) {
    super(message);
    this.name = "EngineError";
    this.line = line;
    this.phase = phase;
    this.column = column;
  }
}

export type Operand =
  | { type: "reg"; reg: number }
  | { type: "imm"; value: number }
  | { type: "label"; label: string }
  | { type: "mem"; offset: number; reg: number }
  | { type: "label_hi"; label: string }
  | { type: "label_lo"; label: string }
  | { type: "mem_label_lo"; label: string; reg: number };

export interface AssembledInstruction {
  address: number;
  opcode: string;
  operands: Operand[];
  sourceLine: string;
  lineNumber: number;
  encoded: number; // 32-bit unsigned MIPS machine code
}

export interface DataSegmentEntry {
  address: number;
  bytes: number[];
}

export interface AssembledProgram {
  instructions: AssembledInstruction[];
  instructionMap: Map<number, AssembledInstruction>;
  dataEntries: DataSegmentEntry[];
  symbolTable: Map<string, number>;
  entryAddress: number;
  textStart: number;
  dataStart: number;
  lastLineNumber: number;
}

export interface RunResult {
  output: string;
  error: string | null;
  errorLine?: number | null;
  stepsExecuted?: number;
  exitCode?: number;
}

export interface MemoryReader {
  readByte(address: number): number;
  readByteUnsigned(address: number): number;
  readHalf(address: number, signed?: boolean): number;
  readWord(address: number): number;
  readWordUnsigned(address: number): number;
  readRange(startAddress: number, length: number): Uint8Array;
}

export interface SessionState {
  pc: number;
  registers: Int32Array;
  hi: number;
  lo: number;
  memory: MemoryReader;
  output: string;
  error: string | null;
  errorLine: number | null;
  currentLine: number | null;
  halted: boolean;
  hitBreakpoint: boolean;
  canStepBack: boolean;
  stepsExecuted: number;
  changedRegisters: number[];
  changedHi: boolean;
  changedLo: boolean;
  breakpoints: number[];
  textStart: number;
  dataStart: number;
  entryAddress: number;
  program: AssembledProgram | null;
}

export interface Session {
  getState(): SessionState;
  step(): SessionState;
  stepBack(): SessionState;
  reset(): SessionState;
  run(maxSteps?: number): SessionState;
  setBreakpoints(lines: number[]): void;
  toggleBreakpoint(line: number): number[];
  getBreakpoints(): number[];
}
