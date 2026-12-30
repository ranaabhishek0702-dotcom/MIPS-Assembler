import { EngineError, Token } from "./types";
import { REGISTER_MAP } from "./registers";

export class Lexer {
  private pos = 0;
  private line = 1;
  private column = 1;
  private length: number;

  constructor(private source: string) {
    this.length = source.length;
  }

  tokenize(): Token[] {
    const tokens: Token[] = [];

    while (this.pos < this.length) {
      const char = this.source[this.pos];

      // Newline
      if (char === "\n") {
        tokens.push({
          type: "NEWLINE",
          value: "\n",
          line: this.line,
          column: this.column,
        });
        this.advance();
        this.line++;
        this.column = 1;
        continue;
      }

      // Whitespace
      if (char === " " || char === "\t" || char === "\r") {
        this.advance();
        continue;
      }

      // Comments: # until end of line
      if (char === "#") {
        while (this.pos < this.length && this.source[this.pos] !== "\n") {
          this.advance();
        }
        continue;
      }

      // Punctuations
      if (char === ":") {
        tokens.push({
          type: "COLON",
          value: ":",
          line: this.line,
          column: this.column,
        });
        this.advance();
        continue;
      }
      if (char === ",") {
        tokens.push({
          type: "COMMA",
          value: ",",
          line: this.line,
          column: this.column,
        });
        this.advance();
        continue;
      }
      if (char === "(") {
        tokens.push({
          type: "LPAREN",
          value: "(",
          line: this.line,
          column: this.column,
        });
        this.advance();
        continue;
      }
      if (char === ")") {
        tokens.push({
          type: "RPAREN",
          value: ")",
          line: this.line,
          column: this.column,
        });
        this.advance();
        continue;
      }

      // String literal
      if (char === '"') {
        tokens.push(this.readString());
        continue;
      }

      // Char literal
      if (char === "'") {
        tokens.push(this.readChar());
        continue;
      }

      // Directives starting with dot
      if (char === ".") {
        tokens.push(this.readDirective());
        continue;
      }

      // Registers starting with $
      if (char === "$") {
        tokens.push(this.readRegister());
        continue;
      }

      // Numbers (including negative)
      if (
        this.isDigit(char) ||
        (char === "-" && this.isDigit(this.peekNext()))
      ) {
        tokens.push(this.readNumber());
        continue;
      }

      // Identifiers / Instructions / Labels
      if (this.isIdentStart(char)) {
        tokens.push(this.readIdentifier());
        continue;
      }

      throw new EngineError(
        `Unexpected character '${char}' at line ${this.line}, column ${this.column}`,
        this.line,
        "lexer",
        this.column
      );
    }

    tokens.push({
      type: "EOF",
      value: "",
      line: this.line,
      column: this.column,
    });

    return tokens;
  }

  private advance(): string {
    const ch = this.source[this.pos];
    this.pos++;
    this.column++;
    return ch;
  }

  private peek(): string {
    return this.source[this.pos];
  }

  private peekNext(): string {
    return this.pos + 1 < this.length ? this.source[this.pos + 1] : "";
  }

  private isDigit(ch: string): boolean {
    return ch >= "0" && ch <= "9";
  }

  private isHexDigit(ch: string): boolean {
    return (
      (ch >= "0" && ch <= "9") ||
      (ch >= "a" && ch <= "f") ||
      (ch >= "A" && ch <= "F")
    );
  }

  private isIdentStart(ch: string): boolean {
    return (ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || ch === "_";
  }

  private isIdentChar(ch: string): boolean {
    return this.isIdentStart(ch) || this.isDigit(ch);
  }

  private readString(): Token {
    const startLine = this.line;
    const startCol = this.column;
    this.advance(); // consume opening quote

    let str = "";
    while (this.pos < this.length && this.peek() !== '"') {
      const ch = this.peek();
      if (ch === "\n") {
        throw new EngineError(
          `Unterminated string literal at line ${startLine}`,
          startLine,
          "lexer",
          startCol
        );
      }
      this.advance();
      if (ch === "\\") {
        if (this.pos >= this.length) {
          throw new EngineError(
            `Unterminated string literal at line ${startLine}`,
            startLine,
            "lexer",
            startCol
          );
        }
        const esc = this.advance();
        switch (esc) {
          case "n":
            str += "\n";
            break;
          case "t":
            str += "\t";
            break;
          case "r":
            str += "\r";
            break;
          case "0":
            str += "\0";
            break;
          case "\\":
            str += "\\";
            break;
          case '"':
            str += '"';
            break;
          case "'":
            str += "'";
            break;
          default:
            str += esc;
        }
      } else {
        str += ch;
      }
    }

    if (this.pos >= this.length) {
      throw new EngineError(
        `Unterminated string literal at line ${startLine}`,
        startLine,
        "lexer",
        startCol
      );
    }
    this.advance(); // consume closing quote

    return {
      type: "STRING",
      value: str,
      line: startLine,
      column: startCol,
    };
  }

  private readChar(): Token {
    const startLine = this.line;
    const startCol = this.column;
    this.advance(); // consume opening single quote

    if (this.pos >= this.length || this.peek() === "\n") {
      throw new EngineError(
        `Unterminated character literal at line ${startLine}`,
        startLine,
        "lexer",
        startCol
      );
    }

    let charVal = "";
    if (this.peek() === "\\") {
      this.advance();
      if (this.pos >= this.length) {
        throw new EngineError(
          `Unterminated character literal at line ${startLine}`,
          startLine,
          "lexer",
          startCol
        );
      }
      const esc = this.advance();
      switch (esc) {
        case "n":
          charVal = "\n";
          break;
        case "t":
          charVal = "\t";
          break;
        case "r":
          charVal = "\r";
          break;
        case "0":
          charVal = "\0";
          break;
        case "\\":
          charVal = "\\";
          break;
        case "'":
          charVal = "'";
          break;
        default:
          charVal = esc;
      }
    } else {
      charVal = this.advance();
    }

    if (this.pos >= this.length || this.peek() !== "'") {
      throw new EngineError(
        `Unterminated character literal at line ${startLine}`,
        startLine,
        "lexer",
        startCol
      );
    }
    this.advance(); // consume closing quote

    return {
      type: "CHAR",
      value: charVal,
      line: startLine,
      column: startCol,
    };
  }

  private readDirective(): Token {
    const startLine = this.line;
    const startCol = this.column;
    let val = this.advance(); // include '.'

    while (this.pos < this.length && this.isIdentChar(this.peek())) {
      val += this.advance();
    }

    return {
      type: "DIRECTIVE",
      value: val.toLowerCase(),
      line: startLine,
      column: startCol,
    };
  }

  private readRegister(): Token {
    const startLine = this.line;
    const startCol = this.column;
    let val = this.advance(); // include '$'

    while (this.pos < this.length && this.isIdentChar(this.peek())) {
      val += this.advance();
    }

    const lower = val.toLowerCase();
    if (lower in REGISTER_MAP) {
      return {
        type: "REGISTER",
        value: lower,
        line: startLine,
        column: startCol,
      };
    }

    throw new EngineError(
      `Invalid register '${val}' at line ${startLine}`,
      startLine,
      "lexer",
      startCol
    );
  }

  private readNumber(): Token {
    const startLine = this.line;
    const startCol = this.column;
    let numStr = "";

    if (this.peek() === "-") {
      numStr += this.advance();
    }

    if (
      this.peek() === "0" &&
      (this.peekNext() === "x" || this.peekNext() === "X")
    ) {
      numStr += this.advance(); // 0
      numStr += this.advance(); // x
      let digits = 0;
      while (this.pos < this.length && this.isHexDigit(this.peek())) {
        numStr += this.advance();
        digits++;
      }
      if (digits === 0) {
        throw new EngineError(
          `Invalid hexadecimal literal '${numStr}' at line ${startLine}`,
          startLine,
          "lexer",
          startCol
        );
      }
    } else if (
      this.peek() === "0" &&
      (this.peekNext() === "b" || this.peekNext() === "B")
    ) {
      numStr += this.advance(); // 0
      numStr += this.advance(); // b
      let digits = 0;
      while (
        this.pos < this.length &&
        (this.peek() === "0" || this.peek() === "1")
      ) {
        numStr += this.advance();
        digits++;
      }
      if (digits === 0) {
        throw new EngineError(
          `Invalid binary literal '${numStr}' at line ${startLine}`,
          startLine,
          "lexer",
          startCol
        );
      }
    } else {
      while (this.pos < this.length && this.isDigit(this.peek())) {
        numStr += this.advance();
      }
    }

    return {
      type: "INTEGER",
      value: numStr,
      line: startLine,
      column: startCol,
    };
  }

  private readIdentifier(): Token {
    const startLine = this.line;
    const startCol = this.column;
    let val = "";

    while (this.pos < this.length && this.isIdentChar(this.peek())) {
      val += this.advance();
    }

    return {
      type: "IDENTIFIER",
      value: val,
      line: startLine,
      column: startCol,
    };
  }
}
