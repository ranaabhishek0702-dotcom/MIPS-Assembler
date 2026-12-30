# MIPS IDE

A browser-based MIPS assembler and simulator. Write MIPS assembly, assemble it, then run or step through it while watching the registers and memory change. Everything runs client-side: no backend, no account, no install.

**[Live demo](https://mips-assembler.vercel.app)** · **[Source](https://github.com/ranaabhishek0702-dotcom/MIPS-Assembler)**

## Features

- **Editor.** Monaco with a MIPS grammar: instructions, pseudo-instructions, directives, registers and labels are highlighted, and the current line is marked while stepping.
- **Starter program.** The editor opens with a program that prints `Hello from MIPS!` and exits cleanly, so Run does something useful on the first click.
- **Run.** Assembles the whole program and executes it. `Ctrl+Enter` (or `Cmd+Enter`) runs from anywhere in the editor.
- **Step, Back, Reset.** Execute one instruction at a time, undo the last instruction, or start over. Stepping is backed by a bounded history, so Back is limited to the last 1,000 instructions.
- **Breakpoints.** Click the editor gutter; Run stops at the breakpoint with the state intact.
- **Registers.** All 32 general-purpose registers plus `PC`, `HI` and `LO`, in hex or decimal, with the values changed by the last step highlighted.
- **Memory.** Hex and ASCII view of simulated memory, with jumps to `.text`, `.data` and the stack.
- **Input.** A stdin buffer the program reads line by line through syscalls 5 and 8.
- **Actionable errors.** Assembler and runtime errors carry the source line, for example `Unknown instruction 'frobnicate' at line 4` or `Immediate out of range (100000; valid range -32768..32767) for 'addi' at line 3`.
- **Examples.** Hello World, Sum 1 to N, Factorial (recursive), Array Loop and Read Integer.

## Instruction set

| Category | Mnemonics |
| --- | --- |
| Arithmetic | `add` `addu` `sub` `subu` `addi` `addiu` `mult` `multu` `div` `divu` `mul` `rem` `mfhi` `mflo` `mthi` `mtlo` |
| Logic and shifts | `and` `or` `xor` `nor` `andi` `ori` `xori` `sll` `srl` `sra` `sllv` `srlv` `srav` |
| Comparison | `slt` `sltu` `slti` `sltiu` |
| Memory | `lw` `sw` `lb` `lbu` `lh` `lhu` `sh` `sb` `lui` |
| Branches | `beq` `bne` `blez` `bgtz` `bltz` `bgez` `beqz` `bnez` |
| Jumps | `j` `jal` `jr` `jalr` |
| Other | `syscall` `nop` |

`mul` and `rem` are the three-operand forms, `mul $d, $s, $t` and `rem $d, $s, $t`. They are expanded during assembly into `mult` + `mflo` and `div` + `mfhi`, so `mult`/`div` leave their result in `HI`/`LO` while `mul`/`rem` write a register directly. A constant is accepted as the third operand.

Pseudo-instructions: `li` `la` `move` `blt` `bgt` `ble` `bge` `not` `neg` `abs`. They are expanded into real instructions during assembly.

Branch operands: `beq`, `bne`, `blt`, `bgt`, `ble` and `bge` accept a constant where a register is expected, in either position. The constant is materialised into `$at` and the branch compares against it, the way MARS does:

```
beq $t0, 5, done     # assembles as
                     #   addiu $at, $zero, 5
                     #   beq   $t0, $at, done
```

Constants that do not fit in 16 bits are built with `lui`/`ori`. Two constant operands, or an operand that is neither a register, a constant nor a label, is still an error. Because the expansion uses `$at`, do not keep a live value there across such a branch.

Directives: `.data` `.text` `.globl` `.word` `.byte` `.half` `.space` `.ascii` `.asciiz` `.align`.

Registers: all named registers (`$zero`, `$t0`, `$sp`, `$ra`, and so on) and `$0` through `$31`.

### Syscalls

| `$v0` | Service |
| --- | --- |
| 1 | print integer in `$a0` |
| 4 | print null-terminated string at address in `$a0` |
| 5 | read integer from stdin into `$v0` |
| 8 | read string into buffer at `$a0`, length `$a1` |
| 10 | exit |
| 11 | print character in `$a0` |
| 12 | read character into `$v0` |
| 17 | exit with code in `$a0` |

stdin is consumed one line per read. Running out of input is a normal error, not a crash: `End of input (stdin) reached while reading integer (syscall 5)`.

### Memory map

| Segment | Start |
| --- | --- |
| `.text` | `0x00400000` |
| `.data` | `0x10010000` |
| Stack | grows down from `0x7ffffffc` |

## How the engine works

`src/engine/` is plain TypeScript with no React, DOM or Next.js imports, so it can be tested and reused on its own.

1. **`lexer.ts`** turns source into tokens with line and column positions.
2. **`assembler.ts`** assembles in two passes. Pass one records labels and directives, lays out the data segment and expands pseudo-instructions; pass two resolves label references and encodes every instruction.
3. **`encoder.ts`** produces 32-bit R, I and J type machine code.
4. **`simulator.ts`** runs fetch, decode, execute, memory access and writeback over 32 registers, `PC`, `HI`, `LO` and flat byte-addressed memory. It owns syscalls, the stdin buffer, and a 1,000,000 step limit that turns a runaway loop into `step limit reached at line 6` instead of a frozen tab.
5. **`session.ts`** wraps the simulator for the UI: single steps, bounded undo history, breakpoints and change tracking for the register panel.

The UI talks to the engine through one function, `runProgram(source, input)`, which returns `{ output, error, errorLine }`. Stepping uses `createSession(source, input, breakpoints)`.

## Getting started

Requires Node.js 20 or newer and npm 10 or newer.

```bash
npm install
npm run dev          # http://localhost:3000
npm test             # 48 unit tests (Vitest)
npm run lint         # ESLint
npm run build        # static export in out/
```

`next.config.ts` sets `output: 'export'`, so `npm run build` emits a fully static site in `out/` that can be served from any static host.

## Project structure

```
src/
├── app/                 Next.js App Router entry, layout and global styles
├── components/          Editor, panels, resizable layout, workspace state
├── engine/              Lexer, assembler, encoder, memory, simulator, session
│   └── index.test.ts    Engine, assembler, syscall, error and stepping tests
└── lib/                 MIPS Monarch grammar and theme, example programs
```

## Status and known gaps

Working today: assembling, running, stepping forwards and backwards, breakpoints, register and memory inspection, syscalls, line-numbered errors, constant operands in branches, `mul` and `rem`, the starter program and the five built-in examples. The engine and the editor grammar are covered by 48 unit tests (`npm test`).

Not implemented, and rejected with a clear error rather than assembled incorrectly:

- **Floating point, traps and exceptions, multi-file linking.**
- **Syntax highlighting for every accepted mnemonic.** The editor grammar covers the common instructions; `multu`, `divu`, `lhu`, `sllv`, `srlv`, `srav`, `bltz`, `bgez`, `beqz`, `bnez` and the `.align` directive assemble correctly but are not yet coloured in the editor.

## License

MIT, see [LICENSE](LICENSE).
