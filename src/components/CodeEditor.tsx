"use client";

import React, { useCallback } from "react";
import Editor, { BeforeMount, OnMount } from "@monaco-editor/react";
import {
  registerMipsLanguage,
  MIPS_LANGUAGE_ID,
  MIPS_THEME_DARK,
} from "@/lib/mipsLanguage";

export interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({ value, onChange }) => {
  const handleEditorWillMount: BeforeMount = useCallback((monaco) => {
    registerMipsLanguage(monaco);
  }, []);

  const handleEditorDidMount: OnMount = useCallback((editor) => {
    // Focus editor on initial mount
    editor.focus();
  }, []);

  return (
    <div className="w-full h-full relative bg-[#12141a]">
      <Editor
        height="100%"
        width="100%"
        language={MIPS_LANGUAGE_ID}
        theme={MIPS_THEME_DARK}
        value={value}
        onChange={(val) => onChange(val ?? "")}
        beforeMount={handleEditorWillMount}
        onMount={handleEditorDidMount}
        loading={
          <div className="flex items-center justify-center h-full text-zinc-500 font-mono text-xs">
            Loading Monaco editor...
          </div>
        }
        options={{
          lineNumbers: "on",
          roundedSelection: false,
          scrollBeyondLastLine: false,
          readOnly: false,
          cursorStyle: "line",
          automaticLayout: true,
          tabSize: 4,
          insertSpaces: true,
          fontSize: 13,
          fontFamily:
            "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
          minimap: {
            enabled: false,
          },
          padding: {
            top: 12,
            bottom: 12,
          },
          renderLineHighlight: "all",
          contextmenu: true,
        }}
      />
    </div>
  );
};
