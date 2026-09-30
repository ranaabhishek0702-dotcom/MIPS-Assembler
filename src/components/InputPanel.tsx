import React from "react";
import { Terminal } from "lucide-react";

export interface InputPanelProps {
  value: string;
  onChange: (value: string) => void;
}

export const InputPanel: React.FC<InputPanelProps> = ({ value, onChange }) => {
  return (
    <div className="flex flex-col gap-1.5 flex-1 min-h-[140px]">
      <div className="flex items-center justify-between">
        <label
          htmlFor="stdin-input"
          className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300"
        >
          <Terminal className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
          <span>Input</span>
        </label>
        <span className="text-[11px] text-zinc-500 font-mono">stdin</span>
      </div>

      <textarea
        id="stdin-input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Enter input here (one value per line)"
        aria-label="Program standard input"
        rows={4}
        className="w-full flex-1 bg-zinc-900 border border-zinc-800 rounded-md p-2.5 text-xs font-mono text-zinc-200 placeholder-zinc-500 resize-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none focus:border-zinc-700 transition-colors"
      />

      <p className="text-[11px] text-zinc-400">
        If your program reads input, add it above before running.
      </p>
    </div>
  );
};
