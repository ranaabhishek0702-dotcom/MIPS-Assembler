export const REGISTER_MAP: Record<string, number> = {
  // Constant 0
  $zero: 0,
  $0: 0,

  // Assembler temporary
  $at: 1,
  $1: 1,

  // Function results and expression evaluation
  $v0: 2,
  $2: 2,
  $v1: 3,
  $3: 3,

  // Arguments
  $a0: 4,
  $4: 4,
  $a1: 5,
  $5: 5,
  $a2: 6,
  $6: 6,
  $a3: 7,
  $7: 7,

  // Temporaries
  $t0: 8,
  $8: 8,
  $t1: 9,
  $9: 9,
  $t2: 10,
  $10: 10,
  $t3: 11,
  $11: 11,
  $t4: 12,
  $12: 12,
  $t5: 13,
  $13: 13,
  $t6: 14,
  $14: 14,
  $t7: 15,
  $15: 15,

  // Saved temporaries
  $s0: 16,
  $16: 16,
  $s1: 17,
  $17: 17,
  $s2: 18,
  $18: 18,
  $s3: 19,
  $19: 19,
  $s4: 20,
  $20: 20,
  $s5: 21,
  $21: 21,
  $s6: 22,
  $22: 22,
  $s7: 23,
  $23: 23,

  // Temporaries (continued)
  $t8: 24,
  $24: 24,
  $t9: 25,
  $25: 25,

  // Reserved for OS kernel
  $k0: 26,
  $26: 26,
  $k1: 27,
  $27: 27,

  // Global pointer
  $gp: 28,
  $28: 28,

  // Stack pointer
  $sp: 29,
  $29: 29,

  // Frame pointer
  $fp: 30,
  $s8: 30,
  $30: 30,

  // Return address
  $ra: 31,
  $31: 31,
};

export const REGISTER_NAMES: string[] = [
  "$zero",
  "$at",
  "$v0",
  "$v1",
  "$a0",
  "$a1",
  "$a2",
  "$a3",
  "$t0",
  "$t1",
  "$t2",
  "$t3",
  "$t4",
  "$t5",
  "$t6",
  "$t7",
  "$s0",
  "$s1",
  "$s2",
  "$s3",
  "$s4",
  "$s5",
  "$s6",
  "$s7",
  "$t8",
  "$t9",
  "$k0",
  "$k1",
  "$gp",
  "$sp",
  "$fp",
  "$ra",
];

export function parseRegister(token: string): number | null {
  const normalized = token.trim().toLowerCase();
  if (normalized in REGISTER_MAP) {
    return REGISTER_MAP[normalized];
  }
  return null;
}

export function getRegisterName(index: number): string {
  if (index >= 0 && index < 32) {
    return REGISTER_NAMES[index];
  }
  return `$${index}`;
}
