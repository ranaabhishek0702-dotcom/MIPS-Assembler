import React from "react";
import { Settings, Code2 } from "lucide-react";
import { MIPS_EXAMPLES } from "@/lib/examples";

export interface EditorHeaderProps {
  onSelectExample: (exampleId: string) => void;
  selectedExampleId: string;
}

export const EditorHeader: React.FC<EditorHeaderProps> = ({
  onSelectExample,
  selectedExampleId,
}) => {
  return (
    <div className="h-10 bg-zinc-900 border-b border-zinc-800 px-3 flex items-center justify-between select-none shrink-0">
      <div className="flex items-center gap-2">
        <label
          htmlFor="examples-select"
          className="flex items-center gap-1.5 text-xs font-medium text-zinc-400"
        >
          <Code2 className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
          <span>Examples:</span>
        </label>
        <select
          id="examples-select"
          value={selectedExampleId}
          onChange={(e) => onSelectExample(e.target.value)}
          aria-label="Select MIPS code example"
          className="text-xs bg-zinc-800 text-zinc-200 border border-zinc-700 rounded px-2.5 py-1 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none cursor-pointer hover:bg-zinc-750 transition-colors"
        >
          <option value="" disabled>
            Select Example
          </option>
          {MIPS_EXAMPLES.map((ex) => (
            <option key={ex.id} value={ex.id} className="bg-zinc-800">
              {ex.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Editor settings"
          title="Editor settings"
          className="p-1.5 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 rounded transition-colors focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none"
        >
          <Settings className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
