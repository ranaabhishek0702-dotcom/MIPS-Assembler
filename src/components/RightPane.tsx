"use client";

import React, { useState } from "react";
import {
  Play,
  StepForward,
  StepBack,
  RotateCcw,
  Terminal,
  Cpu,
  Database,
} from "lucide-react";
import { InputPanel } from "./InputPanel";
import { OutputPanel } from "./OutputPanel";
import { RegistersPanel } from "./RegistersPanel";
import { MemoryViewer } from "./MemoryViewer";
import type { MemoryReader } from "@/engine";

export type InspectorTab = "io" | "registers" | "memory";

export interface RightPaneProps {
  input: string;
  onInputChange: (value: string) => void;
  output: string;
  error: string | null;
  onRun: () => void;
  onStep: () => void;
  onStepBack: () => void;
  onReset: () => void;
  canStepBack: boolean;
  isHalted: boolean;
  isStepping: boolean;
  hitBreakpoint: boolean;
  currentLine: number | null;
  stepsExecuted: number;
  registers: Int32Array;
  pc: number;
  hi: number;
  lo: number;
  changedRegisters: number[];
  changedHi: boolean;
  changedLo: boolean;
  memory: MemoryReader;
  dataStart: number;
  textStart: number;
  memoryVersion: number;
  isRunning?: boolean;
}

export const RightPane: React.FC<RightPaneProps> = ({
  input,
  onInputChange,
  output,
  error,
  onRun,
  onStep,
  onStepBack,
  onReset,
  canStepBack,
  isHalted,
  isStepping,
  hitBreakpoint,
  currentLine,
  stepsExecuted,
  registers,
  pc,
  hi,
  lo,
  changedRegisters,
  changedHi,
  changedLo,
  memory,
  dataStart,
  textStart,
  memoryVersion,
  isRunning = false,
}) => {
  const [activeTab, setActiveTab] = useState<InspectorTab>("io");

  const hasRegChange = changedRegisters.length > 0 || changedHi || changedLo;
  const stackPointer = (registers[29] ?? 0x7ffffffc) >>> 0;

  return (
    <div className="flex flex-col h-full bg-zinc-950 p-3.5 gap-3 overflow-hidden">
      {/* Execution Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onRun}
            disabled={isRunning}
            aria-label="Run MIPS Program"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white text-xs font-semibold tracking-wide transition-all shadow-md shadow-blue-900/30 focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:outline-none disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            <span>Run</span>
          </button>

          <button
            type="button"
            onClick={onStep}
            disabled={isRunning || (isStepping && isHalted)}
            aria-label="Step forward one instruction"
            title="Step forward (F10)"
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:outline-none disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <StepForward className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Step</span>
          </button>

          <button
            type="button"
            onClick={onStepBack}
            disabled={isRunning || !canStepBack}
            aria-label="Step back one instruction"
            title="Step back"
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:outline-none disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <StepBack className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back</span>
          </button>

          <button
            type="button"
            onClick={onReset}
            disabled={isRunning}
            aria-label="Reset simulation"
            title="Reset session"
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:outline-none disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-[10px] font-mono text-zinc-500">
          {hitBreakpoint && currentLine !== null ? (
            <span className="px-1.5 py-0.5 rounded bg-red-500/20 border border-red-500/40 text-red-300">
              Breakpoint L{currentLine}
            </span>
          ) : isStepping && currentLine !== null ? (
            <span className="px-1.5 py-0.5 rounded bg-blue-500/15 border border-blue-500/40 text-blue-300">
              Line {currentLine} · {stepsExecuted} step
              {stepsExecuted === 1 ? "" : "s"}
            </span>
          ) : isStepping && isHalted && !error ? (
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
              Exited · {stepsExecuted} step{stepsExecuted === 1 ? "" : "s"}
            </span>
          ) : (
            <span className="hidden sm:inline-block">Ctrl+Enter to run</span>
          )}
        </div>
      </div>

      {/* Inspector Tabs */}
      <div
        role="tablist"
        aria-label="Inspector panels"
        className="flex items-center gap-1 border-b border-zinc-800 shrink-0"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "io"}
          onClick={() => setActiveTab("io")}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border-b-2 -mb-px transition-colors cursor-pointer ${
            activeTab === "io"
              ? "border-blue-500 text-zinc-100"
              : "border-transparent text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
          <span>I/O</span>
          {error && (
            <span
              className="w-1.5 h-1.5 rounded-full bg-red-400"
              aria-label="Error present"
            />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "registers"}
          onClick={() => setActiveTab("registers")}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border-b-2 -mb-px transition-colors cursor-pointer ${
            activeTab === "registers"
              ? "border-blue-500 text-zinc-100"
              : "border-transparent text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Registers</span>
          {hasRegChange && (
            <span
              className="w-1.5 h-1.5 rounded-full bg-amber-400"
              aria-label="Registers changed"
            />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "memory"}
          onClick={() => setActiveTab("memory")}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border-b-2 -mb-px transition-colors cursor-pointer ${
            activeTab === "memory"
              ? "border-blue-500 text-zinc-100"
              : "border-transparent text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Database className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Memory</span>
        </button>
      </div>

      {/* Inline error notice when viewing Registers/Memory tab */}
      {error && activeTab !== "io" && (
        <div
          role="alert"
          className="px-2.5 py-1.5 rounded border border-red-500/40 bg-red-500/10 text-[11px] font-mono text-red-300 truncate shrink-0"
          title={error}
        >
          {error}
        </div>
      )}

      {/* Active Tab Body */}
      {activeTab === "io" && (
        <div className="flex flex-col flex-1 min-h-0 gap-3 overflow-y-auto">
          <InputPanel value={input} onChange={onInputChange} />
          <OutputPanel output={output} error={error} />
        </div>
      )}

      {activeTab === "registers" && (
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden gap-1.5">
          {!isStepping && (
            <p className="text-[11px] text-zinc-500 shrink-0">
              Click <strong className="text-zinc-300">Step</strong> or set a
              breakpoint in the editor gutter to inspect live execution state.
            </p>
          )}
          <RegistersPanel
            registers={registers}
            pc={pc}
            hi={hi}
            lo={lo}
            changedRegisters={changedRegisters}
            changedHi={changedHi}
            changedLo={changedLo}
          />
        </div>
      )}

      {activeTab === "memory" && (
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden gap-1.5">
          {!isStepping && (
            <p className="text-[11px] text-zinc-500 shrink-0">
              Click <strong className="text-zinc-300">Step</strong> or set a
              breakpoint in the editor gutter to inspect live memory contents.
            </p>
          )}
          <MemoryViewer
            memory={memory}
            dataStart={dataStart}
            textStart={textStart}
            stackPointer={stackPointer}
            version={memoryVersion}
          />
        </div>
      )}
    </div>
  );
};
