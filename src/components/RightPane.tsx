import React from "react";
import { Play } from "lucide-react";
import { InputPanel } from "./InputPanel";
import { OutputPanel } from "./OutputPanel";

export interface RightPaneProps {
  input: string;
  onInputChange: (value: string) => void;
  output: string;
  error: string | null;
  onRun: () => void;
  isRunning?: boolean;
}

export const RightPane: React.FC<RightPaneProps> = ({
  input,
  onInputChange,
  output,
  error,
  onRun,
  isRunning = false,
}) => {
  return (
    <div className="flex flex-col h-full bg-zinc-950 p-3.5 gap-3.5 overflow-y-auto">
      {/* Run Button (primary blue) */}
      <div className="flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={onRun}
          disabled={isRunning}
          aria-label="Run MIPS Program"
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2 rounded-md bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white text-xs font-semibold tracking-wide transition-all shadow-md shadow-blue-900/30 focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 focus-visible:outline-none disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
          <span>Run</span>
        </button>

        <span className="text-[11px] text-zinc-500 font-mono hidden sm:inline-block">
          Ctrl + Enter to run
        </span>
      </div>

      {/* Input Panel with stdin textarea and helper text */}
      <InputPanel value={input} onChange={onInputChange} />

      {/* Output Panel with monospace scrollable area */}
      <OutputPanel output={output} error={error} />
    </div>
  );
};
