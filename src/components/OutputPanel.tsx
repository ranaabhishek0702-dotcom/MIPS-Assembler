import React from "react";
import { MonitorPlay } from "lucide-react";

export interface OutputPanelProps {
  output: string;
  error: string | null;
}

export const OutputPanel: React.FC<OutputPanelProps> = ({ output, error }) => {
  return (
    <div className="flex flex-col flex-1 min-h-[160px] gap-1.5 overflow-hidden">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
          <MonitorPlay
            className="w-3.5 h-3.5 text-emerald-400"
            aria-hidden="true"
          />
          <span>Output</span>
        </div>
        <span className="text-[11px] text-zinc-500 font-mono">
          stdout / stderr
        </span>
      </div>

      <div
        role="region"
        aria-label="Program output"
        className="w-full flex-1 bg-zinc-900 border border-zinc-800 rounded-md p-3 text-xs font-mono overflow-auto select-text min-h-[120px]"
      >
        {error ? (
          <pre className="text-red-400 whitespace-pre-wrap font-mono leading-relaxed m-0">
            {error}
          </pre>
        ) : output ? (
          <pre className="text-zinc-200 whitespace-pre-wrap font-mono leading-relaxed m-0">
            {output}
          </pre>
        ) : (
          <span className="text-zinc-600 italic select-none">
            {/* Empty by default */}
          </span>
        )}
      </div>
    </div>
  );
};
