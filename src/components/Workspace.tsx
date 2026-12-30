"use client";

import React, { useState, useRef, useCallback, useEffect } from "react";
import { TopBar } from "./TopBar";
import { EditorHeader } from "./EditorHeader";
import { CodeEditor, EditorErrorMarker } from "./CodeEditor";
import { RightPane } from "./RightPane";
import { ResizableDivider } from "./ResizableDivider";
import { DEFAULT_MIPS_CODE, MIPS_EXAMPLES } from "@/lib/examples";
import {
  createSession,
  Memory,
  runProgram,
  Session,
  SessionState,
} from "@/engine";

const MIN_PANE_WIDTH_PX = 280;
const DEFAULT_LEFT_PERCENTAGE = 60;

const EMPTY_MEMORY = new Memory();
const DEFAULT_REGS = new Int32Array(32);

export const Workspace: React.FC = () => {
  const [sourceCode, setSourceCode] = useState<string>(DEFAULT_MIPS_CODE);
  const [stdinInput, setStdinInput] = useState<string>("");
  const [stdoutOutput, setStdoutOutput] = useState<string>("");
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [errorLine, setErrorLine] = useState<number | null>(null);
  const [selectedExampleId, setSelectedExampleId] = useState<string>("");
  const [leftWidthPct, setLeftWidthPct] = useState<number>(
    DEFAULT_LEFT_PERCENTAGE
  );
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isDesktop, setIsDesktop] = useState<boolean>(true);

  const [breakpoints, setBreakpoints] = useState<number[]>([]);
  const [sessionState, setSessionState] = useState<SessionState | null>(null);
  const [memoryVersion, setMemoryVersion] = useState<number>(0);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const sessionRef = useRef<Session | null>(null);

  const applySessionState = useCallback((state: SessionState) => {
    setSessionState(state);
    setStdoutOutput(state.output);
    setRuntimeError(state.error);
    setErrorLine(state.errorLine);
    setMemoryVersion((v) => v + 1);
  }, []);

  const ensureSession = useCallback((): Session => {
    if (!sessionRef.current) {
      sessionRef.current = createSession(sourceCode, stdinInput, breakpoints);
    }
    return sessionRef.current;
  }, [sourceCode, stdinInput, breakpoints]);

  const invalidateSession = useCallback(() => {
    sessionRef.current = null;
    setSessionState(null);
  }, []);

  // Monitor responsive breakpoint (768px)
  useEffect(() => {
    const handleResize = () => {
      setIsDesktop(window.innerWidth >= 768);
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const handleSourceChange = useCallback(
    (nextSource: string) => {
      setSourceCode(nextSource);
      invalidateSession();
      setRuntimeError(null);
      setErrorLine(null);
    },
    [invalidateSession]
  );

  const handleInputChange = useCallback(
    (nextInput: string) => {
      setStdinInput(nextInput);
      invalidateSession();
    },
    [invalidateSession]
  );

  const handleToggleBreakpoint = useCallback((line: number) => {
    setBreakpoints((prev) => {
      const next = prev.includes(line)
        ? prev.filter((l) => l !== line)
        : [...prev, line].sort((a, b) => a - b);
      if (sessionRef.current) {
        sessionRef.current.setBreakpoints(next);
      }
      return next;
    });
  }, []);

  // Continuous run: goes through runProgram when no breakpoints are set;
  // uses the stepwise session when breakpoints are active so execution pauses at them.
  const handleRun = useCallback(() => {
    if (breakpoints.length > 0) {
      const session = ensureSession();
      session.setBreakpoints(breakpoints);
      applySessionState(session.run());
      return;
    }

    invalidateSession();
    const result = runProgram(sourceCode, stdinInput);
    setStdoutOutput(result.output);
    setRuntimeError(result.error);
    setErrorLine(result.errorLine ?? null);
  }, [
    breakpoints,
    ensureSession,
    applySessionState,
    invalidateSession,
    sourceCode,
    stdinInput,
  ]);

  const handleStep = useCallback(() => {
    if (!sessionRef.current) {
      const session = createSession(sourceCode, stdinInput, breakpoints);
      sessionRef.current = session;
      const initial = session.getState();
      if (initial.error) {
        applySessionState(initial);
        return;
      }
      applySessionState(session.step());
      return;
    }
    applySessionState(sessionRef.current.step());
  }, [sourceCode, stdinInput, breakpoints, applySessionState]);

  const handleStepBack = useCallback(() => {
    if (!sessionRef.current) return;
    applySessionState(sessionRef.current.stepBack());
  }, [applySessionState]);

  const handleReset = useCallback(() => {
    if (sessionRef.current) {
      sessionRef.current.reset();
      sessionRef.current = null;
    }
    setSessionState(null);
    setStdoutOutput("");
    setRuntimeError(null);
    setErrorLine(null);
    setMemoryVersion((v) => v + 1);
  }, []);

  // Handle example selection
  const handleSelectExample = useCallback(
    (exampleId: string) => {
      setSelectedExampleId(exampleId);
      const example = MIPS_EXAMPLES.find((ex) => ex.id === exampleId);
      if (example) {
        setSourceCode(example.code);
        setBreakpoints([]);
        invalidateSession();
        setStdoutOutput("");
        setRuntimeError(null);
        setErrorLine(null);
      }
    },
    [invalidateSession]
  );

  // Keyboard shortcuts: Ctrl/Cmd+Enter to run
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        handleRun();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleRun]);

  // Pointer event drag handling for resizable divider
  const handleDividerPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsDragging(true);

      const handlePointerMove = (moveEvent: PointerEvent) => {
        if (!containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        const totalWidth = rect.width;

        if (totalWidth <= 0) return;

        const currentX = moveEvent.clientX - rect.left;
        const minPct = (MIN_PANE_WIDTH_PX / totalWidth) * 100;
        const maxPct = 100 - minPct;

        if (minPct >= maxPct) return;

        const rawPct = (currentX / totalWidth) * 100;
        const clampedPct = Math.min(Math.max(rawPct, minPct), maxPct);

        setLeftWidthPct(clampedPct);
      };

      const handlePointerUp = () => {
        setIsDragging(false);
        window.removeEventListener("pointermove", handlePointerMove);
        window.removeEventListener("pointerup", handlePointerUp);
        window.removeEventListener("pointercancel", handlePointerUp);
      };

      window.addEventListener("pointermove", handlePointerMove);
      window.addEventListener("pointerup", handlePointerUp);
      window.addEventListener("pointercancel", handlePointerUp);
    },
    []
  );

  const errorMarker: EditorErrorMarker | null =
    runtimeError && errorLine
      ? { line: errorLine, message: runtimeError }
      : null;

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-zinc-950 text-zinc-100 font-sans select-none">
      {/* Top Application Bar */}
      <TopBar />

      {/* Main Workspace: Split editor (left) and inspector (right) */}
      <main
        ref={containerRef}
        className="flex-1 flex flex-col md:flex-row min-h-0 relative select-text"
      >
        {/* Overlay while dragging to prevent Monaco from swallowing pointer events */}
        {isDragging && (
          <div className="fixed inset-0 z-50 cursor-col-resize select-none" />
        )}

        {/* Left Pane: Editor */}
        <section
          aria-label="Code Editor"
          style={isDesktop ? { width: `${leftWidthPct}%` } : undefined}
          className="flex flex-col h-1/2 md:h-full min-h-0 border-b md:border-b-0 border-zinc-800 shrink-0 md:shrink"
        >
          <EditorHeader
            onSelectExample={handleSelectExample}
            selectedExampleId={selectedExampleId}
          />
          <div className="flex-1 min-h-0">
            <CodeEditor
              value={sourceCode}
              onChange={handleSourceChange}
              activeLine={sessionState?.currentLine ?? null}
              errorMarker={errorMarker}
              breakpoints={breakpoints}
              onToggleBreakpoint={handleToggleBreakpoint}
            />
          </div>
        </section>

        {/* Draggable Divider (hidden on mobile) */}
        <ResizableDivider
          onPointerDown={handleDividerPointerDown}
          isDragging={isDragging}
        />

        {/* Right Pane: Controls, I/O, Registers & Memory */}
        <section
          aria-label="Execution and Output"
          style={isDesktop ? { width: `${100 - leftWidthPct}%` } : undefined}
          className="flex-1 flex flex-col h-1/2 md:h-full min-h-0 overflow-hidden"
        >
          <RightPane
            input={stdinInput}
            onInputChange={handleInputChange}
            output={stdoutOutput}
            error={runtimeError}
            onRun={handleRun}
            onStep={handleStep}
            onStepBack={handleStepBack}
            onReset={handleReset}
            canStepBack={sessionState?.canStepBack ?? false}
            isHalted={sessionState?.halted ?? false}
            isStepping={sessionState !== null}
            hitBreakpoint={sessionState?.hitBreakpoint ?? false}
            currentLine={sessionState?.currentLine ?? null}
            stepsExecuted={sessionState?.stepsExecuted ?? 0}
            registers={sessionState?.registers ?? DEFAULT_REGS}
            pc={sessionState?.pc ?? 0}
            hi={sessionState?.hi ?? 0}
            lo={sessionState?.lo ?? 0}
            changedRegisters={sessionState?.changedRegisters ?? []}
            changedHi={sessionState?.changedHi ?? false}
            changedLo={sessionState?.changedLo ?? false}
            memory={sessionState?.memory ?? EMPTY_MEMORY}
            dataStart={sessionState?.dataStart ?? 0x10010000}
            textStart={sessionState?.textStart ?? 0x00400000}
            memoryVersion={memoryVersion}
          />
        </section>
      </main>
    </div>
  );
};
