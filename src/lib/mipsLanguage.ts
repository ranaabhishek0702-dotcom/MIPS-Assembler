import type * as monacoEditor from "monaco-editor";

export const MIPS_LANGUAGE_ID = "mips";
export const MIPS_THEME_DARK = "mips-dark";

export const directives = [
  ".data",
  ".text",
  ".globl",
  ".global",
  ".align",
  ".word",
  ".byte",
  ".half",
  ".space",
  ".asciiz",
  ".ascii",
];

export const instructions = [
  "add",
  "addi",
  "addu",
  "addiu",
  "sub",
  "subu",
  "and",
  "andi",
  "or",
  "ori",
  "xor",
  "xori",
  "nor",
  "sll",
  "srl",
  "sra",
  "sllv",
  "srlv",
  "srav",
  "slt",
  "slti",
  "sltu",
  "sltiu",
  "lw",
  "sw",
  "lb",
  "lbu",
  "sb",
  "lh",
  "lhu",
  "sh",
  "lui",
  "beq",
  "bne",
  "blez",
  "bgtz",
  "bltz",
  "bgez",
  "j",
  "jal",
  "jr",
  "jalr",
  "mult",
  "multu",
  "div",
  "divu",
  "mul",
  "rem",
  "mfhi",
  "mflo",
  "mthi",
  "mtlo",
  "syscall",
  "nop",
];

export const pseudoInstructions = [
  "li",
  "la",
  "move",
  "blt",
  "bgt",
  "ble",
  "bge",
  "beqz",
  "bnez",
  "not",
  "neg",
  "abs",
];

export const registers = [
  // Named registers
  "$zero",
  "$at",
  "$v0",
  "$v1",
  "$a0",
  "$a1",
  "$a2",
  "$a3",
  "$t0",
  "$t1",
  "$t2",
  "$t3",
  "$t4",
  "$t5",
  "$t6",
  "$t7",
  "$s0",
  "$s1",
  "$s2",
  "$s3",
  "$s4",
  "$s5",
  "$s6",
  "$s7",
  "$t8",
  "$t9",
  "$k0",
  "$k1",
  "$gp",
  "$sp",
  "$fp",
  "$ra",
  // Numbered forms ($0 - $31)
  ...Array.from({ length: 32 }, (_, i) => `$${i}`),
];

export const mipsLanguageConfig: monacoEditor.languages.LanguageConfiguration =
  {
    comments: {
      lineComment: "#",
    },
    brackets: [
      ["(", ")"],
      ["[", "]"],
    ],
    autoClosingPairs: [
      { open: "(", close: ")" },
      { open: "[", close: "]" },
      { open: '"', close: '"' },
    ],
    surroundingPairs: [
      { open: "(", close: ")" },
      { open: "[", close: "]" },
      { open: '"', close: '"' },
    ],
  };

export const mipsTokensProvider: monacoEditor.languages.IMonarchLanguage = {
  defaultToken: "",
  ignoreCase: true,
  tokenPostfix: ".mips",

  directives,
  instructions,
  pseudoInstructions,
  registers,

  tokenizer: {
    root: [
      // Line comments
      [/#.*$/, "comment"],

      // Strings
      [/"([^"\\]|\\.)*"/, "string"],

      // Labels (e.g. main: or loop_1:)
      [/^[ \t]*[a-zA-Z_]\w*(?=\s*:)/, "type.label"],
      [/[a-zA-Z_]\w*(?=\s*:)/, "type.label"],

      // Directives starting with dot (e.g. .data, .asciiz)
      [
        /\.[a-zA-Z_]\w*/,
        {
          cases: {
            "@directives": "keyword.directive",
            "@default": "keyword.directive",
          },
        },
      ],

      // Registers with dollar sign (e.g. $t0, $zero, $4)
      [
        /\$[a-zA-Z0-9]+/,
        {
          cases: {
            "@registers": "variable.register",
            "@default": "variable.register",
          },
        },
      ],

      // Numbers: hex and decimals (including negative numbers)
      [/0[xX][0-9a-fA-F]+/, "number.hex"],
      [/-?\b\d+\b/, "number"],

      // Instruction mnemonics and pseudo-instructions
      [
        /[a-zA-Z_]\w*/,
        {
          cases: {
            "@instructions": "keyword.instruction",
            "@pseudoInstructions": "keyword.pseudo",
            "@default": "identifier",
          },
        },
      ],

      // Delimiters
      [/[,:()]/, "delimiter"],

      // Whitespace
      { include: "@whitespace" },
    ],

    whitespace: [[/[ \t\r\n]+/, "white"]],
  },
};

export const mipsThemeDark: monacoEditor.editor.IStandaloneThemeData = {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "comment", foreground: "6A9955", fontStyle: "italic" },
    { token: "keyword.directive", foreground: "C586C0", fontStyle: "bold" },
    { token: "variable.register", foreground: "4EC9B0", fontStyle: "bold" },
    { token: "keyword.instruction", foreground: "569CD6", fontStyle: "bold" },
    { token: "keyword.pseudo", foreground: "4FC1FF" },
    { token: "type.label", foreground: "DCDCAA", fontStyle: "bold" },
    { token: "number", foreground: "B5CEA8" },
    { token: "number.hex", foreground: "B5CEA8" },
    { token: "string", foreground: "CE9178" },
    { token: "delimiter", foreground: "9CA3AF" },
    { token: "identifier", foreground: "D4D4D4" },
  ],
  colors: {
    "editor.background": "#12141a",
    "editor.foreground": "#e5e7eb",
    "editorLineNumber.foreground": "#4b5563",
    "editorLineNumber.activeForeground": "#93c5fd",
    "editorCursor.foreground": "#60a5fa",
    "editor.lineHighlightBackground": "#1e2430",
    "editor.selectionBackground": "#264f78",
    "editor.inactiveSelectionBackground": "#3a3d41",
  },
};

let isMipsRegistered = false;

export function registerMipsLanguage(monaco: typeof monacoEditor): void {
  if (isMipsRegistered) return;

  const languages = monaco.languages.getLanguages();
  const exists = languages.some((lang) => lang.id === MIPS_LANGUAGE_ID);

  if (!exists) {
    monaco.languages.register({ id: MIPS_LANGUAGE_ID });
    monaco.languages.setMonarchTokensProvider(
      MIPS_LANGUAGE_ID,
      mipsTokensProvider
    );
    monaco.languages.setLanguageConfiguration(
      MIPS_LANGUAGE_ID,
      mipsLanguageConfig
    );
  }

  monaco.editor.defineTheme(MIPS_THEME_DARK, mipsThemeDark);
  isMipsRegistered = true;
}
