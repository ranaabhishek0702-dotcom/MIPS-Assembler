import { AssembledInstruction, Operand } from "./types";

function rType(
  rs: number,
  rt: number,
  rd: number,
  shamt: number,
  funct: number
): number {
  return (
    ((0 << 26) |
      ((rs & 0x1f) << 21) |
      ((rt & 0x1f) << 16) |
      ((rd & 0x1f) << 11) |
      ((shamt & 0x1f) << 6) |
      (funct & 0x3f)) >>>
    0
  );
}

function iType(op: number, rs: number, rt: number, imm: number): number {
  return (
    (((op & 0x3f) << 26) |
      ((rs & 0x1f) << 21) |
      ((rt & 0x1f) << 16) |
      (imm & 0xffff)) >>>
    0
  );
}

function jType(op: number, targetAddr: number): number {
  return (((op & 0x3f) << 26) | ((targetAddr >>> 2) & 0x03ffffff)) >>> 0;
}

function reg(op: Operand | undefined): number {
  return op && op.type === "reg" ? op.reg : 0;
}

function imm(op: Operand | undefined): number {
  return op && op.type === "imm" ? op.value : 0;
}

function mem(op: Operand | undefined): { offset: number; reg: number } {
  if (op && op.type === "mem") {
    return { offset: op.offset, reg: op.reg };
  }
  return { offset: 0, reg: 0 };
}

/**
 * Encodes a resolved (post-Pass-2, real) MIPS instruction into its 32-bit
 * unsigned machine code word.
 */
export function encodeInstruction(inst: AssembledInstruction): number {
  const { opcode, operands: ops, address } = inst;

  switch (opcode) {
    // R-type arithmetic/logic: op rd, rs, rt
    case "add":
      return rType(reg(ops[1]), reg(ops[2]), reg(ops[0]), 0, 0x20);
    case "addu":
      return rType(reg(ops[1]), reg(ops[2]), reg(ops[0]), 0, 0x21);
    case "sub":
      return rType(reg(ops[1]), reg(ops[2]), reg(ops[0]), 0, 0x22);
    case "subu":
      return rType(reg(ops[1]), reg(ops[2]), reg(ops[0]), 0, 0x23);
    case "and":
      return rType(reg(ops[1]), reg(ops[2]), reg(ops[0]), 0, 0x24);
    case "or":
      return rType(reg(ops[1]), reg(ops[2]), reg(ops[0]), 0, 0x25);
    case "xor":
      return rType(reg(ops[1]), reg(ops[2]), reg(ops[0]), 0, 0x26);
    case "nor":
      return rType(reg(ops[1]), reg(ops[2]), reg(ops[0]), 0, 0x27);
    case "slt":
      return rType(reg(ops[1]), reg(ops[2]), reg(ops[0]), 0, 0x2a);
    case "sltu":
      return rType(reg(ops[1]), reg(ops[2]), reg(ops[0]), 0, 0x2b);

    // R-type shifts: op rd, rt, shamt
    case "sll":
      return rType(0, reg(ops[1]), reg(ops[0]), imm(ops[2]), 0x00);
    case "srl":
      return rType(0, reg(ops[1]), reg(ops[0]), imm(ops[2]), 0x02);
    case "sra":
      return rType(0, reg(ops[1]), reg(ops[0]), imm(ops[2]), 0x03);
    case "sllv":
      return rType(reg(ops[2]), reg(ops[1]), reg(ops[0]), 0, 0x04);
    case "srlv":
      return rType(reg(ops[2]), reg(ops[1]), reg(ops[0]), 0, 0x06);
    case "srav":
      return rType(reg(ops[2]), reg(ops[1]), reg(ops[0]), 0, 0x07);

    // R-type jumps
    case "jr":
      return rType(reg(ops[0]), 0, 0, 0, 0x08);
    case "jalr":
      if (ops.length >= 2) {
        return rType(reg(ops[1]), 0, reg(ops[0]), 0, 0x09);
      }
      return rType(reg(ops[0]), 0, 31, 0, 0x09);

    // R-type HI/LO & multiply/divide
    case "mfhi":
      return rType(0, 0, reg(ops[0]), 0, 0x10);
    case "mthi":
      return rType(reg(ops[0]), 0, 0, 0, 0x11);
    case "mflo":
      return rType(0, 0, reg(ops[0]), 0, 0x12);
    case "mtlo":
      return rType(reg(ops[0]), 0, 0, 0, 0x13);
    case "mult":
      return rType(reg(ops[0]), reg(ops[1]), 0, 0, 0x18);
    case "multu":
      return rType(reg(ops[0]), reg(ops[1]), 0, 0, 0x19);
    case "div":
      return rType(reg(ops[0]), reg(ops[1]), 0, 0, 0x1a);
    case "divu":
      return rType(reg(ops[0]), reg(ops[1]), 0, 0, 0x1b);

    // Special
    case "syscall":
      return 0x0000000c;
    case "nop":
      return 0x00000000;

    // I-type arithmetic/logic: op rt, rs, imm
    case "addi":
      return iType(0x08, reg(ops[1]), reg(ops[0]), imm(ops[2]));
    case "addiu":
      return iType(0x09, reg(ops[1]), reg(ops[0]), imm(ops[2]));
    case "slti":
      return iType(0x0a, reg(ops[1]), reg(ops[0]), imm(ops[2]));
    case "sltiu":
      return iType(0x0b, reg(ops[1]), reg(ops[0]), imm(ops[2]));
    case "andi":
      return iType(0x0c, reg(ops[1]), reg(ops[0]), imm(ops[2]));
    case "ori":
      return iType(0x0d, reg(ops[1]), reg(ops[0]), imm(ops[2]));
    case "xori":
      return iType(0x0e, reg(ops[1]), reg(ops[0]), imm(ops[2]));
    case "lui":
      return iType(0x0f, 0, reg(ops[0]), imm(ops[1]));

    // I-type memory: op rt, offset(rs)
    case "lb": {
      const m = mem(ops[1]);
      return iType(0x20, m.reg, reg(ops[0]), m.offset);
    }
    case "lh": {
      const m = mem(ops[1]);
      return iType(0x21, m.reg, reg(ops[0]), m.offset);
    }
    case "lw": {
      const m = mem(ops[1]);
      return iType(0x23, m.reg, reg(ops[0]), m.offset);
    }
    case "lbu": {
      const m = mem(ops[1]);
      return iType(0x24, m.reg, reg(ops[0]), m.offset);
    }
    case "lhu": {
      const m = mem(ops[1]);
      return iType(0x25, m.reg, reg(ops[0]), m.offset);
    }
    case "sb": {
      const m = mem(ops[1]);
      return iType(0x28, m.reg, reg(ops[0]), m.offset);
    }
    case "sh": {
      const m = mem(ops[1]);
      return iType(0x29, m.reg, reg(ops[0]), m.offset);
    }
    case "sw": {
      const m = mem(ops[1]);
      return iType(0x2b, m.reg, reg(ops[0]), m.offset);
    }

    // I-type branches: PC-relative word offset from (address + 4)
    case "beq": {
      const offset = (imm(ops[2]) - (address + 4)) >> 2;
      return iType(0x04, reg(ops[0]), reg(ops[1]), offset);
    }
    case "bne": {
      const offset = (imm(ops[2]) - (address + 4)) >> 2;
      return iType(0x05, reg(ops[0]), reg(ops[1]), offset);
    }
    case "blez": {
      const offset = (imm(ops[1]) - (address + 4)) >> 2;
      return iType(0x06, reg(ops[0]), 0, offset);
    }
    case "bgtz": {
      const offset = (imm(ops[1]) - (address + 4)) >> 2;
      return iType(0x07, reg(ops[0]), 0, offset);
    }

    // J-type jumps
    case "j":
      return jType(0x02, imm(ops[0]));
    case "jal":
      return jType(0x03, imm(ops[0]));

    default:
      return 0;
  }
}
