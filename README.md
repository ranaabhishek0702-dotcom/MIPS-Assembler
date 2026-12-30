# MIPS IDE

A beginner-friendly, browser-based MIPS assembly editor and simulator running entirely client-side.

> **Note:** This project is an **assembler + simulator, NOT a compiler**. It accepts MIPS assembly text, assembles it into machine instructions, and executes them step-by-step or continuously within a simulated MIPS architectural state entirely inside the user's browser—with zero server round-trips.

---

## Overview & Architecture

MIPS IDE is modeled after fast online competitive programming and learning environments (similar to CodeChef's layout):

- **Code Editor (Left Pane):** Monaco Editor with custom MIPS syntax highlighting (directives, instructions, pseudo-instructions, registers, labels, and numbers) and custom dark theme.
- **Input & Output (Right Pane):** Stdin input buffer and monospace stdout/stderr output panel with runtime error rendering.
- **Pure TypeScript Engine (`src/engine/`):** Isolated execution engine with zero dependencies on React, Next.js, or DOM APIs for maximum testability and portability.

---

## Planned Feature Roadmap

- [x] **Phase 1: Project Foundation & UI Shell**
  - Next.js (App Router) + TypeScript in strict mode
  - Tailwind CSS dark-themed full-viewport layout
  - Monaco editor with custom MIPS Monarch grammar and theme
  - Custom pointer-event resizable pane divider with mobile-responsive collapse
  - Pure TypeScript engine (`runProgram`)
  - Full static export (`output: 'export'`)
  - ESLint + Prettier + Vitest configuration with automated unit tests
- [x] **Phase 2: Lexer & Two-Pass Assembler**
  - Tokenizer and lexical analysis for MIPS instructions and directives
  - Two-pass assembler with symbol table and label resolution
  - Binary encoding into 32-bit MIPS machine code (R-type, I-type, J-type)
  - Data segment allocation (`.asciiz`, `.ascii`, `.word`, `.half`, `.byte`, `.space`)
  - Pseudo-instruction expansion (`li`, `la`, `move`, `blt`, `bgt`, `ble`, `bge`, `not`, `neg`, `abs`)
  - Line-numbered assembler errors surfaced directly as editor markers
- [x] **Phase 3: Client-side MIPS Simulator & CPU Architecture**
  - 32 general-purpose registers (`$0` to `$31`), `PC`, `HI`, `LO`
  - Flat byte-addressed simulated memory (text, data, heap, and stack)
  - Execution cycle (fetch, decode, execute, memory access, writeback)
  - Syscall handling (print integer, print string, read integer, read string, exit) with line-by-line stdin and clear EOF errors
  - Step-limit safeguard (1,000,000 steps) and missing-exit detection
- [x] **Phase 4: Stepper, Register Inspector & Memory Visualizer**
  - Step-forward, step-backward (bounded undo history), reset, breakpoint, and continuous run controls
  - Real-time register state table (all 32 + `PC`, `HI`, `LO`) with changed-value highlighting and hex/dec toggle
  - Memory hex/ASCII inspection viewer with segment quick-jumps (`.data`, stack, `.text`)
  - Active source line highlighting and gutter breakpoints in Monaco editor
- [ ] **Phase 5: Interactive Learning & Polish**
  - Built-in interactive MIPS tutorials and guided exercises
  - Code sharing and export/import functionality
  - Instruction reference search drawer

---

## Getting Started

### Prerequisites

- Node.js 20+ (recommended v22+)
- npm 10+

### Installation

```bash
npm install
```

### Development Server

Starts the Next.js development server at [http://localhost:3000](http://localhost:3000):

```bash
npm run dev
```

### Static Production Build

Generates an optimized static production export in the `out/` directory:

```bash
npm run build
```

### Run Unit Tests

Executes the Vitest test suite:

```bash
npm test
```

### Linting & Formatting

```bash
npm run lint          # Run ESLint
npm run format        # Format files with Prettier
npm run format:check  # Check formatting compliance
```

---

## Project Structure

```
MIPS_ASSEMBLER/
├── src/
│   ├── app/
│   │   ├── favicon.ico
│   │   ├── globals.css          # Dark-theme root styles and scrollbar overrides
│   │   ├── layout.tsx           # Full-viewport HTML root layout
│   │   └── page.tsx             # Dynamic client entry point for Monaco editor
│   ├── components/
│   │   ├── CodeEditor.tsx       # Monaco Editor wrapper with MIPS language, line highlight, markers & breakpoints
│   │   ├── EditorHeader.tsx     # Header bar with Examples dropdown and Settings
│   │   ├── InputPanel.tsx       # Stdin input textarea with helper notes
│   │   ├── MemoryViewer.tsx     # Hex/ASCII memory viewer with segment quick-jumps
│   │   ├── OutputPanel.tsx      # Monospace terminal output & error display
│   │   ├── RegistersPanel.tsx   # All 32 registers + PC/HI/LO with change highlight
│   │   ├── ResizableDivider.tsx # Draggable vertical divider with pointer events
│   │   ├── RightPane.tsx        # Right pane (Run/Step/Back/Reset + I/O, Registers, Memory tabs)
│   │   ├── TopBar.tsx           # Application header and GitHub repository link
│   │   └── Workspace.tsx        # Main responsive layout and simulation session state
│   ├── engine/
│   │   ├── assembler.ts         # Two-pass assembler with pseudo-instruction expansion
│   │   ├── encoder.ts           # 32-bit R/I/J machine code encoder
│   │   ├── index.ts             # Pure TS engine entry point (runProgram, createSession)
│   │   ├── index.test.ts        # Engine, assembler, error, and stepping tests
│   │   ├── lexer.ts             # Tokenizer with line/column diagnostics
│   │   ├── memory.ts            # Paged flat byte-addressed memory
│   │   ├── registers.ts         # Named and numbered register mappings ($0-$31)
│   │   ├── session.ts           # Stepwise debugging session with bounded undo history
│   │   ├── simulator.ts         # Fetch-decode-execute CPU simulator and syscalls
│   │   └── types.ts             # Shared engine types and EngineError
│   └── lib/
│       ├── examples.ts          # Sample MIPS programs (Hello World, Factorial, Read Int, etc.)
│       ├── mipsLanguage.ts      # Custom Monaco Monarch tokenizer and dark theme
│       └── mipsLanguage.test.ts # Grammar token coverage unit tests
├── .prettierrc
├── .prettierignore
├── eslint.config.mjs
├── next.config.ts               # Next.js configuration with output: 'export'
├── package.json
├── tsconfig.json
├── vitest.config.mts
└── README.md
```

---

## License

MIT
