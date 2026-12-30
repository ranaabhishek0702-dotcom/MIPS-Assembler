"use client";

import React, { useState } from "react";
import { Cpu } from "lucide-react";
import { REGISTER_NAMES } from "@/engine";

export interface RegistersPanelProps {
  registers: Int32Array;
  pc: number;
  hi: number;
  lo: number;
  changedRegisters?: number[];
  changedHi?: boolean;
  changedLo?: boolean;
}

type FormatMode = "hex" | "dec";

function toHex32(val: number): string {
  return "0x" + (val >>> 0).toString(16).padStart(8, "0");
}

function formatVal(val: number, mode: FormatMode): string {
  return mode === "hex" ? toHex32(val) : (val | 0).toString(10);
}

export const RegistersPanel: React.FC<RegistersPanelProps> = ({
  registers,
  pc,
  hi,
  lo,
  changedRegisters = [],
  changedHi = false,
  changedLo = false,
}) => {
  const [format, setFormat] = useState<FormatMode>("hex");
  const changedSet = new Set(changedRegisters);

  const specials = [
    { label: "PC", value: pc, changed: false },
    { label: "HI", value: hi, changed: changedHi },
    { label: "LO", value: lo, changed: changedLo },
  ];

  return (
    <div className="flex flex-col flex-1 min-h-0 gap-2 overflow-hidden">
      <div className="flex items-center justify-between shrink-0">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
          <Cpu className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
          <span>Registers</span>
        </div>

        <div
          role="group"
          aria-label="Register display format"
          className="inline-flex rounded border border-zinc-800 bg-zinc-900 overflow-hidden"
        >
          <button
            type="button"
            onClick={() => setFormat("hex")}
            className={`px-2 py-0.5 text-[10px] font-mono transition-colors cursor-pointer ${
              format === "hex"
                ? "bg-blue-600/30 text-blue-300"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            HEX
          </button>
          <button
            type="button"
            onClick={() => setFormat("dec")}
            className={`px-2 py-0.5 text-[10px] font-mono transition-colors cursor-pointer ${
              format === "dec"
                ? "bg-blue-600/30 text-blue-300"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            DEC
          </button>
        </div>
      </div>

      {/* Special registers: PC, HI, LO */}
      <div className="grid grid-cols-3 gap-1.5 shrink-0">
        {specials.map((s) => (
          <div
            key={s.label}
            className={`px-2 py-1.5 rounded border font-mono transition-colors ${
              s.changed
                ? "bg-amber-500/15 border-amber-500/50 text-amber-200"
                : "bg-zinc-900 border-zinc-800 text-zinc-200"
            }`}
          >
            <div className="text-[10px] text-zinc-400 font-semibold">
              {s.label}
            </div>
            <div
              className="text-[11px] truncate"
              title={`Hex: ${toHex32(s.value)} | Dec: ${s.value | 0}`}
            >
              {formatVal(s.value, format)}
            </div>
          </div>
        ))}
      </div>

      {/* All 32 general-purpose registers */}
      <div className="flex-1 min-h-0 overflow-auto rounded-md border border-zinc-800 bg-zinc-900">
        <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 divide-zinc-800/60">
          {REGISTER_NAMES.map((name, idx) => {
            const val = idx === 0 ? 0 : (registers[idx] ?? 0) | 0;
            const isChanged = changedSet.has(idx);
            return (
              <div
                key={name}
                title={`${name} ($${idx}) — Hex: ${toHex32(val)} | Dec: ${val}`}
                className={`flex items-center justify-between px-2.5 py-1 text-[11px] font-mono border-b border-zinc-800/60 sm:odd:border-r transition-colors ${
                  isChanged
                    ? "bg-amber-500/15 text-amber-200"
                    : "hover:bg-zinc-800/50 text-zinc-300"
                }`}
              >
                <span className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`font-semibold ${
                      isChanged ? "text-amber-300" : "text-teal-400"
                    }`}
                  >
                    {name}
                  </span>
                  <span className="text-[10px] text-zinc-500 w-5">${idx}</span>
                </span>
                <span
                  className={
                    isChanged
                      ? "text-amber-200 font-semibold"
                      : val !== 0
                        ? "text-zinc-100"
                        : "text-zinc-500"
                  }
                >
                  {formatVal(val, format)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
