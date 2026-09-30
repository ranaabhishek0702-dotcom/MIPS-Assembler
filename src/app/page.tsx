"use client";

import dynamic from "next/dynamic";
import React from "react";

// Monaco editor requires browser window and DOM APIs, so load Workspace dynamically without SSR
const Workspace = dynamic(
  () => import("@/components/Workspace").then((mod) => mod.Workspace),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-screen w-screen items-center justify-center bg-zinc-950 text-zinc-400 font-mono text-xs">
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <span>Initializing MIPS IDE...</span>
        </div>
      </div>
    ),
  }
);

export default function HomePage() {
  return <Workspace />;
}
