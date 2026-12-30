import { encodeInstruction } from "./encoder";
import { Lexer } from "./lexer";
import { parseRegister } from "./registers";
import {
  AssembledInstruction,
  AssembledProgram,
  DataSegmentEntry,
  EngineError,
  Operand,
  Token,
} from "./types";

const TEXT_START = 0x00400000;
const DATA_START = 0x10010000;
const AT_REG = 1; // $at
const ZERO_REG = 0; // $zero

const LOAD_STORE_OPS = new Set([
  "lw",
  "sw",
  "lb",
  "lbu",
  "sb",
  "lh",
  "lhu",
  "sh",
]);

const R_TYPE_3REG = new Set([
  "add",
  "addu",
  "sub",
  "subu",
  "and",
  "or",
  "xor",
  "nor",
  "slt",
  "sltu",
  "sllv",
  "srlv",
  "srav",
]);

const SHIFT_IMM_OPS = new Set(["sll", "srl", "sra"]);

const I_TYPE_SIGNED = new Set(["addi", "addiu", "slti", "sltiu"]);
const I_TYPE_UNSIGNED = new Set(["andi", "ori", "xori"]);

const BRANCH_2REG = new Set(["beq", "bne"]);
const BRANCH_1REG = new Set(["blez", "bgtz", "bltz", "bgez", "beqz", "bnez"]);
const PSEUDO_BRANCH_2REG = new Set(["blt", "bgt", "ble", "bge"]);

const MULT_DIV_OPS = new Set(["mult", "multu", "div", "divu"]);
const MUL_REM_OPS = new Set(["mul", "rem"]);
const HILO_RD_OPS = new Set(["mfhi", "mflo"]);
const HILO_RS_OPS = new Set(["mthi", "mtlo"]);

const KNOWN_OPCODES = new Set([
  ...R_TYPE_3REG,
  ...SHIFT_IMM_OPS,
  ...I_TYPE_SIGNED,
  ...I_TYPE_UNSIGNED,
  ...LOAD_STORE_OPS,
  ...BRANCH_2REG,
  ...BRANCH_1REG,
  ...PSEUDO_BRANCH_2REG,
  ...MULT_DIV_OPS,
  ...MUL_REM_OPS,
  ...HILO_RD_OPS,
  ...HILO_RS_OPS,
  "lui",
  "j",
  "jal",
  "jr",
  "jalr",
  "syscall",
  "nop",
  "li",
  "la",
  "move",
  "not",
  "neg",
  "abs",
]);

export class Assembler {
  private tokens: Token[] = [];
  private tokenIndex = 0;

  private currentSegment: "text" | "data" = "text";
  private textAddress = TEXT_START;
  private dataAddress = DATA_START;

  private symbolTable: Map<string, number> = new Map();
  private globalSymbols: Set<string> = new Set();

  private instructions: AssembledInstruction[] = [];
  private dataEntries: DataSegmentEntry[] = [];
  private sourceLines: string[] = [];

  constructor(private source: string) {
    this.sourceLines = source.split("\n");
  }

  assemble(): AssembledProgram {
    const lexer = new Lexer(this.source);
    this.tokens = lexer.tokenize();
    this.tokenIndex = 0;

    // Pass 1: Parse directives/labels, expand pseudo-instructions, collect instructions
    this.pass1();

    // Pass 2: Resolve label references and encode 32-bit machine code
    this.pass2();

    let entryAddress = TEXT_START;
    if (this.symbolTable.has("main")) {
      entryAddress = this.symbolTable.get("main")!;
    } else if (this.instructions.length > 0) {
      entryAddress = this.instructions[0].address;
    }

    const instructionMap = new Map<number, AssembledInstruction>();
    let lastLineNumber = 1;
    for (const inst of this.instructions) {
      instructionMap.set(inst.address, inst);
      if (inst.lineNumber > lastLineNumber) {
        lastLineNumber = inst.lineNumber;
      }
    }

    return {
      instructions: this.instructions,
      instructionMap,
      dataEntries: this.dataEntries,
      symbolTable: this.symbolTable,
      entryAddress,
      textStart: TEXT_START,
      dataStart: DATA_START,
      lastLineNumber,
    };
  }

  private error(msg: string, line: number, column?: number): never {
    throw new EngineError(msg, line, "assembler", column);
  }

  private pass1(): void {
    while (!this.isAtEnd()) {
      this.skipNewlines();
      if (this.isAtEnd()) break;

      const token = this.peek();

      // Label definition: identifier followed by colon
      if (token.type === "IDENTIFIER" && this.peekNext()?.type === "COLON") {
        const labelName = token.value;
        const currentAddr =
          this.currentSegment === "text" ? this.textAddress : this.dataAddress;

        if (this.symbolTable.has(labelName)) {
          this.error(
            `Duplicate label '${labelName}' at line ${token.line}`,
            token.line,
            token.column
          );
        }
        this.symbolTable.set(labelName, currentAddr);
        this.advance(); // identifier
        this.advance(); // colon
        continue;
      }

      if (token.type === "DIRECTIVE") {
        this.handleDirective();
        continue;
      }

      if (token.type === "IDENTIFIER") {
        if (this.currentSegment !== "text") {
          this.error(
            `Instruction '${token.value}' is not allowed in .data segment at line ${token.line}`,
            token.line,
            token.column
          );
        }
        this.handleInstruction();
        continue;
      }

      this.error(
        `Unexpected token '${token.value}' at line ${token.line}`,
        token.line,
        token.column
      );
    }
  }

  private pass2(): void {
    // Sub-pass A: resolve all label references first
    for (const inst of this.instructions) {
      for (let i = 0; i < inst.operands.length; i++) {
        const op = inst.operands[i];
        if (op.type === "label") {
          const targetAddr = this.symbolTable.get(op.label);
          if (targetAddr === undefined) {
            this.error(
              `Undefined label '${op.label}' at line ${inst.lineNumber}`,
              inst.lineNumber
            );
          }
          inst.operands[i] = { type: "imm", value: targetAddr };
        } else if (op.type === "label_hi") {
          const targetAddr = this.symbolTable.get(op.label);
          if (targetAddr === undefined) {
            this.error(
              `Undefined label '${op.label}' at line ${inst.lineNumber}`,
              inst.lineNumber
            );
          }
          inst.operands[i] = {
            type: "imm",
            value: (targetAddr >>> 16) & 0xffff,
          };
        } else if (op.type === "label_lo") {
          const targetAddr = this.symbolTable.get(op.label);
          if (targetAddr === undefined) {
            this.error(
              `Undefined label '${op.label}' at line ${inst.lineNumber}`,
              inst.lineNumber
            );
          }
          inst.operands[i] = { type: "imm", value: targetAddr & 0xffff };
        } else if (op.type === "mem_label_lo") {
          const targetAddr = this.symbolTable.get(op.label);
          if (targetAddr === undefined) {
            this.error(
              `Undefined label '${op.label}' at line ${inst.lineNumber}`,
              inst.lineNumber
            );
          }
          // Signed lower 16 bits, matching sign-compensated lui
          const signedLo = (targetAddr << 16) >> 16;
          inst.operands[i] = { type: "mem", offset: signedLo, reg: op.reg };
        }
      }
    }

    // Sub-pass B: sign-compensate `lui $at` paired with pseudo load/store, then encode
    for (let idx = 0; idx < this.instructions.length; idx++) {
      const inst = this.instructions[idx];
      const nextInst = this.instructions[idx + 1];
      if (
        inst.opcode === "lui" &&
        inst.operands[0]?.type === "reg" &&
        inst.operands[0].reg === AT_REG &&
        inst.operands[1]?.type === "imm" &&
        nextInst &&
        nextInst.address === inst.address + 4 &&
        LOAD_STORE_OPS.has(nextInst.opcode) &&
        nextInst.operands[1]?.type === "mem" &&
        nextInst.operands[1].reg === AT_REG &&
        nextInst.lineNumber === inst.lineNumber &&
        nextInst.operands[1].offset < 0
      ) {
        inst.operands[1] = {
          type: "imm",
          value: (inst.operands[1].value + 1) & 0xffff,
        };
      }

      inst.encoded = encodeInstruction(inst);
    }
  }

  private emit(
    opcode: string,
    operands: Operand[],
    lineNumber: number,
    sourceLine: string
  ): void {
    this.instructions.push({
      address: this.textAddress,
      opcode,
      operands,
      sourceLine: sourceLine.trim(),
      lineNumber,
      encoded: 0,
    });
    this.textAddress += 4;
  }

  /**
   * Emits the shortest instruction sequence that loads `value` into `reg`:
   * addiu for 16-bit values, ori for small unsigned values, otherwise
   * lui + ori with a sign-compensated upper half.
   */
  private emitLoadImmediate(
    reg: number,
    value: number,
    lineNumber: number,
    sourceLine: string
  ): void {
    const rt: Operand = { type: "reg", reg };
    const zero: Operand = { type: "reg", reg: ZERO_REG };
    const v = value | 0;

    if (v >= -32768 && v <= 32767) {
      this.emit(
        "addiu",
        [rt, zero, { type: "imm", value: v }],
        lineNumber,
        sourceLine
      );
      return;
    }

    if (v >= 0 && v <= 65535) {
      this.emit(
        "ori",
        [rt, zero, { type: "imm", value: v }],
        lineNumber,
        sourceLine
      );
      return;
    }

    const lower = v & 0xffff;
    const upper = (v >>> 16) & 0xffff;

    this.emit("lui", [rt, { type: "imm", value: upper }], lineNumber, sourceLine);
    if (lower !== 0) {
      this.emit(
        "ori",
        [rt, rt, { type: "imm", value: lower }],
        lineNumber,
        sourceLine
      );
    }
  }

  /**
   * Reads the two compared operands of a branch as registers, materialising a
   * constant into $at the way MARS does, so `beq $t0, 5, label` assembles.
   */
  private branchRegisterOperands(
    opcode: string,
    ops: Operand[],
    lineNumber: number,
    sourceLine: string
  ): [Operand, Operand] {
    const toRegister = (op: Operand | undefined, idx: number): Operand => {
      if (!op) {
        this.error(
          `Missing operand for '${opcode}' at line ${lineNumber}`,
          lineNumber
        );
      }
      if (op.type === "reg") {
        return op;
      }
      if (op.type === "imm") {
        this.emitLoadImmediate(AT_REG, op.value, lineNumber, sourceLine);
        return { type: "reg", reg: AT_REG };
      }
      this.error(
        `Expected register operand #${idx + 1} for '${opcode}' at line ${lineNumber}`,
        lineNumber
      );
    };

    if (ops[0]?.type === "imm" && ops[1]?.type === "imm") {
      this.error(
        `Both compared operands of '${opcode}' cannot be constants at line ${lineNumber}`,
        lineNumber
      );
    }

    return [toRegister(ops[0], 0), toRegister(ops[1], 1)];
  }

  private handleDirective(): void {
    const dirToken = this.advance();
    const dir = dirToken.value;

    switch (dir) {
      case ".data": {
        this.currentSegment = "data";
        this.consumeLineEnd();
        break;
      }
      case ".text": {
        this.currentSegment = "text";
        this.consumeLineEnd();
        break;
      }
      case ".globl":
      case ".global": {
        const sym = this.consume(
          "IDENTIFIER",
          `Expected symbol name after ${dir} at line ${dirToken.line}`,
          dirToken.line
        );
        this.globalSymbols.add(sym.value);
        this.consumeLineEnd();
        break;
      }
      case ".asciiz":
      case ".ascii": {
        if (this.currentSegment !== "data") {
          this.error(
            `Directive '${dir}' is only allowed in .data segment at line ${dirToken.line}`,
            dirToken.line
          );
        }
        const strToken = this.consume(
          "STRING",
          `Expected string literal after ${dir} at line ${dirToken.line}`,
          dirToken.line
        );
        const bytes: number[] = [];
        for (let i = 0; i < strToken.value.length; i++) {
          bytes.push(strToken.value.charCodeAt(i) & 0xff);
        }
        if (dir === ".asciiz") {
          bytes.push(0);
        }
        this.dataEntries.push({
          address: this.dataAddress,
          bytes,
        });
        this.dataAddress += bytes.length;
        this.consumeLineEnd();
        break;
      }
      case ".word": {
        if (this.currentSegment !== "data") {
          this.error(
            `Directive '.word' is only allowed in .data segment at line ${dirToken.line}`,
            dirToken.line
          );
        }
        this.alignData(4);
        const words = this.parseIntegerList(dirToken.line);
        const bytes: number[] = [];
        for (const w of words) {
          if (w < -2147483648 || w > 4294967295) {
            this.error(
              `Immediate out of range for '.word' (${w}) at line ${dirToken.line}`,
              dirToken.line
            );
          }
          bytes.push(w & 0xff);
          bytes.push((w >> 8) & 0xff);
          bytes.push((w >> 16) & 0xff);
          bytes.push((w >> 24) & 0xff);
        }
        this.dataEntries.push({
          address: this.dataAddress,
          bytes,
        });
        this.dataAddress += bytes.length;
        this.consumeLineEnd();
        break;
      }
      case ".half": {
        if (this.currentSegment !== "data") {
          this.error(
            `Directive '.half' is only allowed in .data segment at line ${dirToken.line}`,
            dirToken.line
          );
        }
        this.alignData(2);
        const halves = this.parseIntegerList(dirToken.line);
        const bytes: number[] = [];
        for (const h of halves) {
          if (h < -32768 || h > 65535) {
            this.error(
              `Immediate out of range for '.half' (${h}) at line ${dirToken.line}`,
              dirToken.line
            );
          }
          bytes.push(h & 0xff);
          bytes.push((h >> 8) & 0xff);
        }
        this.dataEntries.push({
          address: this.dataAddress,
          bytes,
        });
        this.dataAddress += bytes.length;
        this.consumeLineEnd();
        break;
      }
      case ".byte": {
        if (this.currentSegment !== "data") {
          this.error(
            `Directive '.byte' is only allowed in .data segment at line ${dirToken.line}`,
            dirToken.line
          );
        }
        const byteVals = this.parseIntegerList(dirToken.line);
        const bytes: number[] = [];
        for (const b of byteVals) {
          if (b < -128 || b > 255) {
            this.error(
              `Immediate out of range for '.byte' (${b}) at line ${dirToken.line}`,
              dirToken.line
            );
          }
          bytes.push(b & 0xff);
        }
        this.dataEntries.push({
          address: this.dataAddress,
          bytes,
        });
        this.dataAddress += bytes.length;
        this.consumeLineEnd();
        break;
      }
      case ".space": {
        if (this.currentSegment !== "data") {
          this.error(
            `Directive '.space' is only allowed in .data segment at line ${dirToken.line}`,
            dirToken.line
          );
        }
        const sizeToken = this.consume(
          "INTEGER",
          `Expected integer size after .space at line ${dirToken.line}`,
          dirToken.line
        );
        const size = this.parseNumber(sizeToken.value);
        if (size < 0) {
          this.error(
            `Negative size (${size}) in .space at line ${dirToken.line}`,
            dirToken.line
          );
        }
        const bytes = new Array<number>(size).fill(0);
        this.dataEntries.push({
          address: this.dataAddress,
          bytes,
        });
        this.dataAddress += size;
        this.consumeLineEnd();
        break;
      }
      case ".align": {
        const alignToken = this.consume(
          "INTEGER",
          `Expected integer alignment power after .align at line ${dirToken.line}`,
          dirToken.line
        );
        const p = this.parseNumber(alignToken.value);
        if (p < 0 || p > 16) {
          this.error(
            `Invalid alignment power (${p}) after .align at line ${dirToken.line}`,
            dirToken.line
          );
        }
        const alignBytes = 1 << p;
        if (this.currentSegment === "data") {
          this.alignData(alignBytes);
        } else {
          this.textAddress =
            Math.ceil(this.textAddress / alignBytes) * alignBytes;
        }
        this.consumeLineEnd();
        break;
      }
      default:
        this.error(
          `Unknown directive '${dir}' at line ${dirToken.line}`,
          dirToken.line,
          dirToken.column
        );
    }
  }

  private alignData(alignment: number): void {
    const remainder = this.dataAddress % alignment;
    if (remainder !== 0) {
      this.dataAddress += alignment - remainder;
    }
  }

  private parseIntegerList(line: number): number[] {
    const list: number[] = [];
    while (true) {
      const tok = this.peek();
      if (tok.type === "CHAR") {
        this.advance();
        list.push(tok.value.charCodeAt(0));
      } else {
        const intTok = this.consume(
          "INTEGER",
          `Expected integer value at line ${line}`,
          line
        );
        list.push(this.parseNumber(intTok.value));
      }

      if (this.peek().type === "COMMA") {
        this.advance();
      } else {
        break;
      }
    }
    return list;
  }

  private handleInstruction(): void {
    const opcodeToken = this.advance();
    const opcode = opcodeToken.value.toLowerCase();
    const line = opcodeToken.line;
    const sourceLine = this.sourceLines[line - 1] || "";

    if (!KNOWN_OPCODES.has(opcode)) {
      this.error(
        `Unknown instruction '${opcodeToken.value}' at line ${line}`,
        line,
        opcodeToken.column
      );
    }

    const operands: Operand[] = [];

    if (this.peek().type !== "NEWLINE" && this.peek().type !== "EOF") {
      while (true) {
        operands.push(this.parseOperand(opcodeToken));
        if (this.peek().type === "COMMA") {
          this.advance();
          if (this.peek().type === "NEWLINE" || this.peek().type === "EOF") {
            this.error(
              `Missing operand after ',' for '${opcode}' at line ${line}`,
              line
            );
          }
        } else {
          break;
        }
      }
    }

    this.consumeLineEnd();

    this.validateAndEmit(opcode, operands, line, sourceLine);
  }

  private validateAndEmit(
    opcode: string,
    ops: Operand[],
    line: number,
    sourceLine: string
  ): void {
    const expectCount = (expected: number, min: number = expected) => {
      if (ops.length < min) {
        this.error(
          `Missing operand for '${opcode}' at line ${line} (expected ${expected}, got ${ops.length})`,
          line
        );
      }
      if (ops.length > expected) {
        this.error(
          `Too many operands for '${opcode}' at line ${line} (expected ${expected}, got ${ops.length})`,
          line
        );
      }
    };

    const expectReg = (idx: number): Operand & { type: "reg" } => {
      const op = ops[idx];
      if (!op || op.type !== "reg") {
        this.error(
          `Expected register operand #${idx + 1} for '${opcode}' at line ${line}`,
          line
        );
      }
      return op;
    };

    const expectImm = (
      idx: number,
      min?: number,
      max?: number
    ): Operand & { type: "imm" } => {
      const op = ops[idx];
      if (!op || op.type !== "imm") {
        this.error(
          `Expected immediate operand #${idx + 1} for '${opcode}' at line ${line}`,
          line
        );
      }
      if (min !== undefined && max !== undefined) {
        if (op.value < min || op.value > max) {
          this.error(
            `Immediate out of range (${op.value}; valid range ${min}..${max}) for '${opcode}' at line ${line}`,
            line
          );
        }
      }
      return op;
    };

    const expectLabel = (idx: number): Operand & { type: "label" } => {
      const op = ops[idx];
      if (!op || op.type !== "label") {
        this.error(
          `Expected label operand #${idx + 1} for '${opcode}' at line ${line}`,
          line
        );
      }
      return op;
    };

    // Zero-operand instructions
    if (opcode === "syscall" || opcode === "nop") {
      expectCount(0);
      this.emit(opcode, [], line, sourceLine);
      return;
    }

    // R-type 3 register: op rd, rs, rt
    if (R_TYPE_3REG.has(opcode)) {
      expectCount(3);
      const rd = expectReg(0);
      const rs = expectReg(1);
      const rt = expectReg(2);
      this.emit(opcode, [rd, rs, rt], line, sourceLine);
      return;
    }

    // Shifts: op rd, rt, shamt (0..31)
    if (SHIFT_IMM_OPS.has(opcode)) {
      expectCount(3);
      const rd = expectReg(0);
      const rt = expectReg(1);
      const shamt = expectImm(2, 0, 31);
      this.emit(opcode, [rd, rt, shamt], line, sourceLine);
      return;
    }

    // I-type signed immediate: op rt, rs, imm (-32768..32767)
    if (I_TYPE_SIGNED.has(opcode)) {
      expectCount(3);
      const rt = expectReg(0);
      const rs = expectReg(1);
      const imm = expectImm(2, -32768, 32767);
      this.emit(opcode, [rt, rs, imm], line, sourceLine);
      return;
    }

    // I-type unsigned immediate: op rt, rs, imm (0..65535)
    if (I_TYPE_UNSIGNED.has(opcode)) {
      expectCount(3);
      const rt = expectReg(0);
      const rs = expectReg(1);
      const imm = expectImm(2, 0, 65535);
      this.emit(opcode, [rt, rs, imm], line, sourceLine);
      return;
    }

    // lui rt, imm (0..65535)
    if (opcode === "lui") {
      expectCount(2);
      const rt = expectReg(0);
      const imm = expectImm(1, 0, 65535);
      this.emit(opcode, [rt, imm], line, sourceLine);
      return;
    }

    // Load / Store: op rt, offset(rs) OR pseudo op rt, label
    if (LOAD_STORE_OPS.has(opcode)) {
      expectCount(2);
      const rt = expectReg(0);
      const addrOp = ops[1];
      if (addrOp.type === "mem") {
        if (addrOp.offset < -32768 || addrOp.offset > 32767) {
          this.error(
            `Immediate out of range (${addrOp.offset}; valid range -32768..32767) for '${opcode}' at line ${line}`,
            line
          );
        }
        this.emit(opcode, [rt, addrOp], line, sourceLine);
        return;
      }
      if (addrOp.type === "label") {
        // Expand `lw $rt, label` -> `lui $at, hi(label)` + `lw $rt, lo(label)($at)`
        // Pass 2 adjusts $at upper if signed lo < 0.
        this.emit(
          "lui",
          [
            { type: "reg", reg: AT_REG },
            { type: "label_hi", label: addrOp.label },
          ],
          line,
          sourceLine
        );
        this.emit(
          opcode,
          [rt, { type: "mem_label_lo", label: addrOp.label, reg: AT_REG }],
          line,
          sourceLine
        );
        return;
      }
      this.error(
        `Expected memory operand 'offset($reg)' or label for '${opcode}' at line ${line}`,
        line
      );
    }

    // Branches: beq/bne rs, rt, label. A constant is accepted where a register
    // is expected and is materialised into $at, as MARS does.
    if (BRANCH_2REG.has(opcode)) {
      expectCount(3);
      const target = expectLabel(2);
      const [rs, rt] = this.branchRegisterOperands(
        opcode,
        ops,
        line,
        sourceLine
      );
      this.emit(opcode, [rs, rt, target], line, sourceLine);
      return;
    }

    // Pseudo branches: blt, bgt, ble, bge rs, rt, label (constants allowed)
    if (PSEUDO_BRANCH_2REG.has(opcode)) {
      expectCount(3);
      const target = expectLabel(2);
      const [rs, rt] = this.branchRegisterOperands(
        opcode,
        ops,
        line,
        sourceLine
      );
      const at: Operand = { type: "reg", reg: AT_REG };
      const zero: Operand = { type: "reg", reg: ZERO_REG };
      if (opcode === "blt") {
        this.emit("slt", [at, rs, rt], line, sourceLine);
        this.emit("bne", [at, zero, target], line, sourceLine);
      } else if (opcode === "bgt") {
        this.emit("slt", [at, rt, rs], line, sourceLine);
        this.emit("bne", [at, zero, target], line, sourceLine);
      } else if (opcode === "ble") {
        this.emit("slt", [at, rt, rs], line, sourceLine);
        this.emit("beq", [at, zero, target], line, sourceLine);
      } else {
        // bge
        this.emit("slt", [at, rs, rt], line, sourceLine);
        this.emit("beq", [at, zero, target], line, sourceLine);
      }
      return;
    }

    // 1-reg branches: blez, bgtz (and bonus beqz, bnez, bltz, bgez)
    if (BRANCH_1REG.has(opcode)) {
      expectCount(2);
      const rs = expectReg(0);
      const target = expectLabel(1);
      if (opcode === "beqz") {
        this.emit(
          "beq",
          [rs, { type: "reg", reg: ZERO_REG }, target],
          line,
          sourceLine
        );
      } else if (opcode === "bnez") {
        this.emit(
          "bne",
          [rs, { type: "reg", reg: ZERO_REG }, target],
          line,
          sourceLine
        );
      } else {
        this.emit(opcode, [rs, target], line, sourceLine);
      }
      return;
    }

    // Jumps: j, jal
    if (opcode === "j" || opcode === "jal") {
      expectCount(1);
      const target = expectLabel(0);
      this.emit(opcode, [target], line, sourceLine);
      return;
    }

    // jr rs
    if (opcode === "jr") {
      expectCount(1);
      const rs = expectReg(0);
      this.emit(opcode, [rs], line, sourceLine);
      return;
    }

    // jalr rs  OR  jalr rd, rs
    if (opcode === "jalr") {
      expectCount(2, 1);
      if (ops.length === 1) {
        const rs = expectReg(0);
        this.emit("jalr", [{ type: "reg", reg: 31 }, rs], line, sourceLine);
      } else {
        const rd = expectReg(0);
        const rs = expectReg(1);
        this.emit("jalr", [rd, rs], line, sourceLine);
      }
      return;
    }

    // mult, multu, div, divu: op rs, rt
    if (MULT_DIV_OPS.has(opcode)) {
      expectCount(2);
      const rs = expectReg(0);
      const rt = expectReg(1);
      this.emit(opcode, [rs, rt], line, sourceLine);
      return;
    }

    // mul rd, rs, rt  ->  mult rs, rt ; mflo rd
    // rem rd, rs, rt  ->  div  rs, rt ; mfhi rd
    // The third operand may also be a constant, which is materialised into $at.
    if (MUL_REM_OPS.has(opcode)) {
      expectCount(3);
      const rd = expectReg(0);
      const rs = expectReg(1);
      const rtOp = ops[2];
      let rt: Operand;
      if (rtOp.type === "reg") {
        rt = rtOp;
      } else if (rtOp.type === "imm") {
        this.emitLoadImmediate(AT_REG, rtOp.value, line, sourceLine);
        rt = { type: "reg", reg: AT_REG };
      } else {
        this.error(
          `Expected register operand #3 for '${opcode}' at line ${line}`,
          line
        );
      }
      if (opcode === "mul") {
        this.emit("mult", [rs, rt], line, sourceLine);
        this.emit("mflo", [rd], line, sourceLine);
      } else {
        this.emit("div", [rs, rt], line, sourceLine);
        this.emit("mfhi", [rd], line, sourceLine);
      }
      return;
    }

    // mfhi, mflo, mthi, mtlo: op r
    if (HILO_RD_OPS.has(opcode) || HILO_RS_OPS.has(opcode)) {
      expectCount(1);
      const r = expectReg(0);
      this.emit(opcode, [r], line, sourceLine);
      return;
    }

    // -----------------------------------------------------------------
    // Pseudo-instructions expanded into real MIPS instructions
    // -----------------------------------------------------------------
    if (opcode === "li") {
      expectCount(2);
      const rt = expectReg(0);
      const imm = expectImm(1, -2147483648, 4294967295);
      this.emitLoadImmediate(rt.reg, imm.value, line, sourceLine);
      return;
    }

    if (opcode === "la") {
      expectCount(2);
      const rt = expectReg(0);
      const label = expectLabel(1);
      const at: Operand = { type: "reg", reg: AT_REG };
      this.emit(
        "lui",
        [at, { type: "label_hi", label: label.label }],
        line,
        sourceLine
      );
      this.emit(
        "ori",
        [rt, at, { type: "label_lo", label: label.label }],
        line,
        sourceLine
      );
      return;
    }

    if (opcode === "move") {
      expectCount(2);
      const rd = expectReg(0);
      const rs = expectReg(1);
      this.emit(
        "addu",
        [rd, rs, { type: "reg", reg: ZERO_REG }],
        line,
        sourceLine
      );
      return;
    }

    if (opcode === "not") {
      expectCount(2);
      const rd = expectReg(0);
      const rs = expectReg(1);
      this.emit(
        "nor",
        [rd, rs, { type: "reg", reg: ZERO_REG }],
        line,
        sourceLine
      );
      return;
    }

    if (opcode === "neg") {
      expectCount(2);
      const rd = expectReg(0);
      const rs = expectReg(1);
      this.emit(
        "sub",
        [rd, { type: "reg", reg: ZERO_REG }, rs],
        line,
        sourceLine
      );
      return;
    }

    if (opcode === "abs") {
      expectCount(2);
      const rd = expectReg(0);
      const rs = expectReg(1);
      const at: Operand = { type: "reg", reg: AT_REG };
      this.emit("sra", [at, rs, { type: "imm", value: 31 }], line, sourceLine);
      this.emit("xor", [rd, rs, at], line, sourceLine);
      this.emit("subu", [rd, rd, at], line, sourceLine);
      return;
    }

    this.error(`Unknown instruction '${opcode}' at line ${line}`, line);
  }

  private parseOperand(contextToken: Token): Operand {
    const tok = this.peek();

    if (tok.type === "REGISTER") {
      this.advance();
      const reg = parseRegister(tok.value);
      if (reg === null) {
        this.error(
          `Invalid register '${tok.value}' at line ${tok.line}`,
          tok.line,
          tok.column
        );
      }
      return { type: "reg", reg };
    }

    if (tok.type === "INTEGER") {
      const numVal = this.parseNumber(tok.value);
      this.advance();

      if (this.peek().type === "LPAREN") {
        this.advance(); // '('
        const regTok = this.consume(
          "REGISTER",
          `Expected register inside memory operand '(...)' at line ${tok.line}`,
          tok.line
        );
        const reg = parseRegister(regTok.value);
        if (reg === null) {
          this.error(
            `Invalid register '${regTok.value}' at line ${regTok.line}`,
            regTok.line,
            regTok.column
          );
        }
        this.consume(
          "RPAREN",
          `Expected closing ')' after memory operand at line ${tok.line}`,
          tok.line
        );
        return { type: "mem", offset: numVal, reg };
      }

      return { type: "imm", value: numVal };
    }

    if (tok.type === "CHAR") {
      this.advance();
      return { type: "imm", value: tok.value.charCodeAt(0) };
    }

    if (tok.type === "LPAREN") {
      this.advance(); // '('
      const regTok = this.consume(
        "REGISTER",
        `Expected register inside memory operand '(...)' at line ${tok.line}`,
        tok.line
      );
      const reg = parseRegister(regTok.value);
      if (reg === null) {
        this.error(
          `Invalid register '${regTok.value}' at line ${regTok.line}`,
          regTok.line,
          regTok.column
        );
      }
      this.consume(
        "RPAREN",
        `Expected closing ')' after memory operand at line ${tok.line}`,
        tok.line
      );
      return { type: "mem", offset: 0, reg };
    }

    if (tok.type === "IDENTIFIER") {
      this.advance();
      return { type: "label", label: tok.value };
    }

    this.error(
      `Unexpected operand '${tok.value}' for instruction '${contextToken.value}' at line ${tok.line}`,
      tok.line,
      tok.column
    );
  }

  private parseNumber(val: string): number {
    if (
      val.startsWith("0x") ||
      val.startsWith("0X") ||
      val.startsWith("-0x") ||
      val.startsWith("-0X")
    ) {
      const isNeg = val.startsWith("-");
      const hexPart = isNeg ? val.slice(3) : val.slice(2);
      const parsed = parseInt(hexPart, 16);
      return isNeg ? -parsed : parsed;
    }
    if (
      val.startsWith("0b") ||
      val.startsWith("0B") ||
      val.startsWith("-0b") ||
      val.startsWith("-0B")
    ) {
      const isNeg = val.startsWith("-");
      const binPart = isNeg ? val.slice(3) : val.slice(2);
      const parsed = parseInt(binPart, 2);
      return isNeg ? -parsed : parsed;
    }
    return parseInt(val, 10);
  }

  private consume(expectedType: string, errorMsg: string, line: number): Token {
    const tok = this.peek();
    if (tok.type !== expectedType) {
      this.error(
        `${errorMsg} (got '${tok.type === "NEWLINE" || tok.type === "EOF" ? "end of line" : tok.value}')`,
        line,
        tok.column
      );
    }
    return this.advance();
  }

  private consumeLineEnd(): void {
    while (!this.isAtEnd()) {
      const type = this.peek().type;
      if (type === "NEWLINE") {
        this.advance();
        break;
      }
      if (type === "EOF") {
        break;
      }
      const tok = this.advance();
      this.error(
        `Unexpected trailing token '${tok.value}' at line ${tok.line}`,
        tok.line,
        tok.column
      );
    }
  }

  private skipNewlines(): void {
    while (!this.isAtEnd() && this.peek().type === "NEWLINE") {
      this.advance();
    }
  }

  private peek(): Token {
    return this.tokens[this.tokenIndex];
  }

  private peekNext(): Token | undefined {
    return this.tokenIndex + 1 < this.tokens.length
      ? this.tokens[this.tokenIndex + 1]
      : undefined;
  }

  private advance(): Token {
    const tok = this.tokens[this.tokenIndex];
    if (!this.isAtEnd()) {
      this.tokenIndex++;
    }
    return tok;
  }

  private isAtEnd(): boolean {
    return (
      this.tokenIndex >= this.tokens.length ||
      this.tokens[this.tokenIndex].type === "EOF"
    );
  }
}
