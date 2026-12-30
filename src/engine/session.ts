import { Assembler } from "./assembler";
import { Memory } from "./memory";
import { DEFAULT_MAX_STEPS, Simulator, StepDelta } from "./simulator";
import { AssembledProgram, EngineError, Session, SessionState } from "./types";

export const MAX_HISTORY = 1000;

/**
 * Fixed-capacity ring buffer for O(1) bounded undo history.
 */
class DeltaHistory {
  private buffer: Array<StepDelta | null>;
  private head = 0; // next write slot
  private count = 0;

  constructor(private readonly capacity: number) {
    this.buffer = new Array<StepDelta | null>(capacity).fill(null);
  }

  get length(): number {
    return this.count;
  }

  push(delta: StepDelta): void {
    this.buffer[this.head] = delta;
    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) {
      this.count++;
    }
  }

  pop(): StepDelta | null {
    if (this.count === 0) return null;
    this.head = (this.head - 1 + this.capacity) % this.capacity;
    const item = this.buffer[this.head];
    this.buffer[this.head] = null;
    this.count--;
    return item;
  }

  peek(): StepDelta | null {
    if (this.count === 0) return null;
    const idx = (this.head - 1 + this.capacity) % this.capacity;
    return this.buffer[idx];
  }

  clear(): void {
    this.buffer.fill(null);
    this.head = 0;
    this.count = 0;
  }
}

export function createSession(
  source: string,
  input: string = "",
  initialBreakpoints: number[] = []
): Session {
  const breakpointSet = new Set<number>(
    initialBreakpoints.filter((l) => Number.isInteger(l) && l > 0)
  );

  let program: AssembledProgram | null = null;
  let simulator: Simulator | null = null;
  let assembleError: string | null = null;
  let assembleErrorLine: number | null = null;

  const trimmed = source.trim();
  if (!trimmed) {
    assembleError = "Error: No MIPS code provided.";
    assembleErrorLine = 1;
  } else {
    try {
      const assembler = new Assembler(source);
      program = assembler.assemble();
      simulator = new Simulator(program, input);
    } catch (err: unknown) {
      if (err instanceof EngineError) {
        assembleError = err.message;
        assembleErrorLine = err.line;
      } else {
        assembleError = err instanceof Error ? err.message : String(err);
        assembleErrorLine = null;
      }
    }
  }

  const history = new DeltaHistory(MAX_HISTORY);
  const emptyMemory = new Memory();
  let lastChangedRegs: number[] = [];
  let lastChangedHi = false;
  let lastChangedLo = false;
  let hitBreakpoint = false;

  const buildState = (): SessionState => {
    const sortedBreakpoints = Array.from(breakpointSet).sort((a, b) => a - b);

    if (!simulator || !program) {
      return {
        pc: 0,
        registers: new Int32Array(32),
        hi: 0,
        lo: 0,
        memory: emptyMemory,
        output: "",
        error: assembleError,
        errorLine: assembleErrorLine,
        currentLine: null,
        halted: true,
        hitBreakpoint: false,
        canStepBack: false,
        stepsExecuted: 0,
        changedRegisters: [],
        changedHi: false,
        changedLo: false,
        breakpoints: sortedBreakpoints,
        textStart: 0x00400000,
        dataStart: 0x10010000,
        entryAddress: 0x00400000,
        program: null,
      };
    }

    return {
      pc: simulator.pc >>> 0,
      registers: new Int32Array(simulator.registers),
      hi: simulator.hi | 0,
      lo: simulator.lo | 0,
      memory: simulator.memory,
      output: simulator.stdout,
      error: simulator.error,
      errorLine: simulator.errorLine,
      currentLine: simulator.getCurrentLine(),
      halted: simulator.isHalted,
      hitBreakpoint,
      canStepBack: history.length > 0,
      stepsExecuted: simulator.stepsExecuted,
      changedRegisters: [...lastChangedRegs],
      changedHi: lastChangedHi,
      changedLo: lastChangedLo,
      breakpoints: sortedBreakpoints,
      textStart: program.textStart,
      dataStart: program.dataStart,
      entryAddress: program.entryAddress,
      program,
    };
  };

  const pushDelta = (delta: StepDelta | null) => {
    if (!delta) return;
    history.push(delta);
    lastChangedRegs = delta.changedRegisters;
    lastChangedHi = delta.changedHi;
    lastChangedLo = delta.changedLo;
  };

  return {
    getState: buildState,

    step(): SessionState {
      hitBreakpoint = false;
      if (!simulator || simulator.isHalted) {
        return buildState();
      }
      if (simulator.stepsExecuted >= DEFAULT_MAX_STEPS) {
        const line = simulator.getCurrentLine() ?? simulator.lastExecutedLine;
        simulator.error = `step limit reached at line ${line} (max ${DEFAULT_MAX_STEPS.toLocaleString()} steps)`;
        simulator.errorLine = line;
        simulator.isHalted = true;
        return buildState();
      }
      try {
        const { delta } = simulator.step(true);
        pushDelta(delta);
      } catch {
        lastChangedRegs = [];
        lastChangedHi = false;
        lastChangedLo = false;
      }
      return buildState();
    },

    stepBack(): SessionState {
      hitBreakpoint = false;
      if (!simulator || history.length === 0) {
        return buildState();
      }
      const delta = history.pop();
      if (!delta) return buildState();
      simulator.revert(delta);
      const prev = history.peek();
      lastChangedRegs = prev ? prev.changedRegisters : [];
      lastChangedHi = prev ? prev.changedHi : false;
      lastChangedLo = prev ? prev.changedLo : false;
      return buildState();
    },

    reset(): SessionState {
      hitBreakpoint = false;
      history.clear();
      lastChangedRegs = [];
      lastChangedHi = false;
      lastChangedLo = false;
      if (simulator) {
        simulator.reset();
      }
      return buildState();
    },

    run(maxSteps: number = DEFAULT_MAX_STEPS): SessionState {
      const resumingFromBreakpoint = hitBreakpoint;
      hitBreakpoint = false;
      if (!simulator || simulator.isHalted) {
        return buildState();
      }

      const startSteps = simulator.stepsExecuted;
      while (!simulator.isHalted && simulator.stepsExecuted < maxSteps) {
        const nextLine = simulator.getCurrentLine();
        const shouldSkipFirst =
          resumingFromBreakpoint && simulator.stepsExecuted === startSteps;
        if (
          !shouldSkipFirst &&
          nextLine !== null &&
          breakpointSet.has(nextLine)
        ) {
          hitBreakpoint = true;
          return buildState();
        }
        try {
          const { delta } = simulator.step(true);
          pushDelta(delta);
        } catch {
          return buildState();
        }
      }

      if (simulator.stepsExecuted >= maxSteps && !simulator.isHalted) {
        const line = simulator.getCurrentLine() ?? simulator.lastExecutedLine;
        simulator.error = `step limit reached at line ${line} (max ${maxSteps.toLocaleString()} steps)`;
        simulator.errorLine = line;
        simulator.isHalted = true;
      }

      return buildState();
    },

    setBreakpoints(lines: number[]): void {
      breakpointSet.clear();
      for (const l of lines) {
        if (Number.isInteger(l) && l > 0) {
          breakpointSet.add(l);
        }
      }
    },

    toggleBreakpoint(line: number): number[] {
      if (!Number.isInteger(line) || line <= 0) {
        return Array.from(breakpointSet).sort((a, b) => a - b);
      }
      if (breakpointSet.has(line)) {
        breakpointSet.delete(line);
      } else {
        breakpointSet.add(line);
      }
      return Array.from(breakpointSet).sort((a, b) => a - b);
    },

    getBreakpoints(): number[] {
      return Array.from(breakpointSet).sort((a, b) => a - b);
    },
  };
}
