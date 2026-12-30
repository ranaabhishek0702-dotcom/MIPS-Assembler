"use client";

import React, { useCallback, useEffect, useRef } from "react";
import Editor, { BeforeMount, OnMount } from "@monaco-editor/react";
import type * as monacoEditor from "monaco-editor";
import {
  registerMipsLanguage,
  MIPS_LANGUAGE_ID,
  MIPS_THEME_DARK,
} from "@/lib/mipsLanguage";

export interface EditorErrorMarker {
  line: number;
  message: string;
}

export interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  activeLine?: number | null;
  errorMarker?: EditorErrorMarker | null;
  breakpoints?: number[];
  onToggleBreakpoint?: (line: number) => void;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({
  value,
  onChange,
  activeLine = null,
  errorMarker = null,
  breakpoints = [],
  onToggleBreakpoint,
}) => {
  const editorRef = useRef<monacoEditor.editor.IStandaloneCodeEditor | null>(
    null
  );
  const monacoRef = useRef<typeof monacoEditor | null>(null);
  const decorationsRef =
    useRef<monacoEditor.editor.IEditorDecorationsCollection | null>(null);
  const toggleBreakpointRef = useRef(onToggleBreakpoint);

  useEffect(() => {
    toggleBreakpointRef.current = onToggleBreakpoint;
  }, [onToggleBreakpoint]);

  const handleEditorWillMount: BeforeMount = useCallback((monaco) => {
    registerMipsLanguage(monaco);
  }, []);

  const handleEditorDidMount: OnMount = useCallback((editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    decorationsRef.current = editor.createDecorationsCollection([]);

    editor.onMouseDown((e) => {
      if (
        e.target.type === monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN &&
        e.target.position?.lineNumber
      ) {
        toggleBreakpointRef.current?.(e.target.position.lineNumber);
      }
    });

    editor.focus();
  }, []);

  // Update decorations for active stepping line, breakpoints, and error line
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    const collection = decorationsRef.current;
    if (!editor || !monaco || !collection) return;

    const model = editor.getModel();
    const maxLine = model ? model.getLineCount() : 1;
    const nextDecorations: monacoEditor.editor.IModelDeltaDecoration[] = [];

    for (const bp of breakpoints) {
      if (bp >= 1 && bp <= maxLine) {
        nextDecorations.push({
          range: new monaco.Range(bp, 1, bp, 1),
          options: {
            glyphMarginClassName: "mips-breakpoint-glyph",
            glyphMarginHoverMessage: {
              value: `Breakpoint at line ${bp} (click to remove)`,
            },
          },
        });
      }
    }

    if (activeLine && activeLine >= 1 && activeLine <= maxLine) {
      nextDecorations.push({
        range: new monaco.Range(activeLine, 1, activeLine, 1),
        options: {
          isWholeLine: true,
          className: "mips-active-line",
          glyphMarginClassName: "mips-active-glyph",
        },
      });
      editor.revealLineInCenterIfOutsideViewport(activeLine);
    }

    if (errorMarker && errorMarker.line >= 1 && errorMarker.line <= maxLine) {
      nextDecorations.push({
        range: new monaco.Range(errorMarker.line, 1, errorMarker.line, 1),
        options: {
          isWholeLine: true,
          className: "mips-error-line",
        },
      });
    }

    collection.set(nextDecorations);
  }, [activeLine, breakpoints, errorMarker, value]);

  // Update Monaco error markers on the offending line
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;

    const model = editor.getModel();
    if (!model) return;

    if (errorMarker && errorMarker.line >= 1) {
      const clampedLine = Math.min(errorMarker.line, model.getLineCount());
      const endColumn = model.getLineMaxColumn(clampedLine);
      monaco.editor.setModelMarkers(model, "mips-assembler", [
        {
          startLineNumber: clampedLine,
          startColumn: 1,
          endLineNumber: clampedLine,
          endColumn: Math.max(endColumn, 2),
          message: errorMarker.message,
          severity: monaco.MarkerSeverity.Error,
        },
      ]);
    } else {
      monaco.editor.setModelMarkers(model, "mips-assembler", []);
    }
  }, [errorMarker, value]);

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
          glyphMargin: true,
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
