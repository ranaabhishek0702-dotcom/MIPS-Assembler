"use client";

import React, { useState, useRef, useCallback, useEffect } from "react";
import { TopBar } from "./TopBar";
import { EditorHeader } from "./EditorHeader";
import { CodeEditor } from "./CodeEditor";
import { RightPane } from "./RightPane";
import { ResizableDivider } from "./ResizableDivider";
import { DEFAULT_MIPS_CODE, MIPS_EXAMPLES } from "@/lib/examples";
import { runProgram } from "@/engine";

const MIN_PANE_WIDTH_PX = 280;
const DEFAULT_LEFT_PERCENTAGE = 60;

export const Workspace: React.FC = () => {
  const [sourceCode, setSourceCode] = useState<string>(DEFAULT_MIPS_CODE);
  const [stdinInput, setStdinInput] = useState<string>("");
  const [stdoutOutput, setStdoutOutput] = useState<string>("");
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [selectedExampleId, setSelectedExampleId] = useState<string>("");
  const [leftWidthPct, setLeftWidthPct] = useState<number>(
    DEFAULT_LEFT_PERCENTAGE
  );
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isDesktop, setIsDesktop] = useState<boolean>(true);

  const containerRef = useRef<HTMLDivElement | null>(null);

  // Monitor responsive breakpoint (768px)
  useEffect(() => {
    const handleResize = () => {
      setIsDesktop(window.innerWidth >= 768);
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Handle program execution via engine stub
  const handleRun = useCallback(() => {
    const result = runProgram(sourceCode, stdinInput);
    setStdoutOutput(result.output);
    setRuntimeError(result.error);
  }, [sourceCode, stdinInput]);

  // Handle example selection
  const handleSelectExample = useCallback((exampleId: string) => {
    setSelectedExampleId(exampleId);
    const example = MIPS_EXAMPLES.find((ex) => ex.id === exampleId);
    if (example) {
      setSourceCode(example.code);
    }
  }, []);

  // Keyboard shortcut: Ctrl+Enter / Cmd+Enter to run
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
        // Enforce minimum width for both left and right panes
        const minPct = (MIN_PANE_WIDTH_PX / totalWidth) * 100;
        const maxPct = 100 - minPct;

        if (minPct >= maxPct) return; // Screen too narrow for resize constraints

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

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-zinc-950 text-zinc-100 font-sans select-none">
      {/* Top Application Bar */}
      <TopBar />

      {/* Main Workspace: Split editor (left) and input/output (right) */}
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
            <CodeEditor value={sourceCode} onChange={setSourceCode} />
          </div>
        </section>

        {/* Draggable Divider (hidden on mobile) */}
        <ResizableDivider
          onPointerDown={handleDividerPointerDown}
          isDragging={isDragging}
        />

        {/* Right Pane: Controls, Input & Output */}
        <section
          aria-label="Execution and Output"
          style={isDesktop ? { width: `${100 - leftWidthPct}%` } : undefined}
          className="flex-1 flex flex-col h-1/2 md:h-full min-h-0 overflow-hidden"
        >
          <RightPane
            input={stdinInput}
            onInputChange={setStdinInput}
            output={stdoutOutput}
            error={runtimeError}
            onRun={handleRun}
          />
        </section>
      </main>
    </div>
  );
};
