import React from "react";
import { GripVertical } from "lucide-react";

export interface ResizableDividerProps {
  onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => void;
  isDragging: boolean;
}

export const ResizableDivider: React.FC<ResizableDividerProps> = ({
  onPointerDown,
  isDragging,
}) => {
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label="Resize left and right panels"
      onPointerDown={onPointerDown}
      className={`hidden md:flex items-center justify-center w-2 cursor-col-resize select-none shrink-0 transition-colors z-20 group relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
        isDragging ? "bg-blue-600" : "bg-zinc-800 hover:bg-zinc-700"
      }`}
    >
      <div
        className={`w-3.5 h-6 rounded flex items-center justify-center pointer-events-none transition-opacity ${
          isDragging
            ? "opacity-100 text-white"
            : "opacity-40 group-hover:opacity-100 text-zinc-400"
        }`}
      >
        <GripVertical className="w-3 h-3" />
      </div>
    </div>
  );
};
