"use client";

import React, { useState, useMemo } from "react";
import { ChevronLeft, ChevronRight, Database } from "lucide-react";
import type { MemoryReader } from "@/engine";

export interface MemoryViewerProps {
  memory: MemoryReader;
  dataStart: number;
  textStart: number;
  stackPointer: number;
  version: number; // bumped whenever execution state updates
}

const BYTES_PER_ROW = 16;
const ROWS_PER_PAGE = 16;
const PAGE_BYTES = BYTES_PER_ROW * ROWS_PER_PAGE;

function toHexAddr(addr: number): string {
  return "0x" + (addr >>> 0).toString(16).padStart(8, "0");
}

function parseHexAddress(raw: string): number | null {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;
  const hex = cleaned.startsWith("0x") ? cleaned.slice(2) : cleaned;
  if (!/^[0-9a-f]+$/.test(hex)) return null;
  const parsed = parseInt(hex, 16);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 0xffffffff) {
    return null;
  }
  return (parsed & ~0xf) >>> 0;
}

export const MemoryViewer: React.FC<MemoryViewerProps> = ({
  memory,
  dataStart,
  textStart,
  stackPointer,
  version,
}) => {
  const [baseAddress, setBaseAddress] = useState<number>(dataStart >>> 0);
  const [addressInput, setAddressInput] = useState<string>(
    toHexAddr(dataStart)
  );
  const [inputError, setInputError] = useState<string | null>(null);

  const jumpTo = (addr: number) => {
    const aligned = (addr & ~0xf) >>> 0;
    setBaseAddress(aligned);
    setAddressInput(toHexAddr(aligned));
    setInputError(null);
  };

  const handleGo = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseHexAddress(addressInput);
    if (parsed === null) {
      setInputError("Invalid hex address");
      return;
    }
    jumpTo(parsed);
  };

  const rows = useMemo(() => {
    void version; // re-read memory whenever stepping version bumps
    const bytes = memory.readRange(baseAddress, PAGE_BYTES);
    const result: Array<{
      addr: number;
      bytes: number[];
      ascii: string;
    }> = [];

    for (let r = 0; r < ROWS_PER_PAGE; r++) {
      const offset = r * BYTES_PER_ROW;
      const rowBytes: number[] = [];
      let ascii = "";
      for (let c = 0; c < BYTES_PER_ROW; c++) {
        const b = bytes[offset + c] ?? 0;
        rowBytes.push(b);
        ascii += b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : ".";
      }
      result.push({
        addr: (baseAddress + offset) >>> 0,
        bytes: rowBytes,
        ascii,
      });
    }
    return result;
  }, [memory, baseAddress, version]);

  const stackViewAddr = Math.max(0, (stackPointer - 64) & ~0xf) >>> 0;

  return (
    <div className="flex flex-col flex-1 min-h-0 gap-2 overflow-hidden">
      <div className="flex items-center justify-between gap-2 shrink-0 flex-wrap">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
          <Database
            className="w-3.5 h-3.5 text-purple-400"
            aria-hidden="true"
          />
          <span>Memory</span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => jumpTo(dataStart)}
            className={`px-2 py-0.5 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
              baseAddress === (dataStart & ~0xf) >>> 0
                ? "bg-blue-600/25 border-blue-500/50 text-blue-300"
                : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200"
            }`}
          >
            .data
          </button>
          <button
            type="button"
            onClick={() => jumpTo(stackViewAddr)}
            className="px-2 py-0.5 text-[10px] font-mono rounded border bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
          >
            Stack
          </button>
          <button
            type="button"
            onClick={() => jumpTo(textStart)}
            className={`px-2 py-0.5 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
              baseAddress === (textStart & ~0xf) >>> 0
                ? "bg-blue-600/25 border-blue-500/50 text-blue-300"
                : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200"
            }`}
          >
            .text
          </button>
        </div>
      </div>

      {/* Address jump bar & paging */}
      <form onSubmit={handleGo} className="flex items-center gap-1.5 shrink-0">
        <input
          type="text"
          value={addressInput}
          onChange={(e) => {
            setAddressInput(e.target.value);
            if (inputError) setInputError(null);
          }}
          aria-label="Memory base hex address"
          placeholder="0x10010000"
          className="flex-1 min-w-0 bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-[11px] font-mono text-zinc-200 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none"
        />
        <button
          type="submit"
          className="px-2.5 py-1 text-[11px] font-medium bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded text-zinc-200 transition-colors cursor-pointer"
        >
          Go
        </button>
        <button
          type="button"
          onClick={() => jumpTo((baseAddress - PAGE_BYTES) >>> 0)}
          aria-label="Previous memory page"
          title="Previous 256 bytes"
          className="p-1 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => jumpTo((baseAddress + PAGE_BYTES) >>> 0)}
          aria-label="Next memory page"
          title="Next 256 bytes"
          className="p-1 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
        >
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </form>

      {inputError && (
        <p className="text-[10px] text-red-400 font-mono shrink-0">
          {inputError}
        </p>
      )}

      {/* Hex + ASCII dump */}
      <div className="flex-1 min-h-0 overflow-auto rounded-md border border-zinc-800 bg-zinc-900 p-2">
        <div className="font-mono text-[11px] leading-relaxed whitespace-pre min-w-max">
          <div className="text-zinc-500 border-b border-zinc-800 pb-1 mb-1">
            {
              "Address     00 01 02 03  04 05 06 07  08 09 0A 0B  0C 0D 0E 0F  ASCII"
            }
          </div>
          {rows.map((row) => (
            <div
              key={row.addr}
              className="flex items-center hover:bg-zinc-800/40 rounded-sm"
            >
              <span className="text-blue-400/90 mr-2.5 select-all">
                {toHexAddr(row.addr)}
              </span>
              <span className="mr-3">
                {row.bytes.map((b, i) => (
                  <span
                    key={i}
                    className={`${
                      b !== 0 ? "text-zinc-100" : "text-zinc-600"
                    } ${i === 3 || i === 7 || i === 11 ? "mr-2" : "mr-1"}`}
                  >
                    {b.toString(16).toUpperCase().padStart(2, "0")}
                  </span>
                ))}
              </span>
              <span className="text-emerald-300/90 border-l border-zinc-800 pl-2">
                {row.ascii}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
