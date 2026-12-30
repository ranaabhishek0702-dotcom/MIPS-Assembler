import { DataSegmentEntry, MemoryReader } from "./types";

const PAGE_SIZE = 4096; // 4KB pages
const PAGE_MASK = PAGE_SIZE - 1;
const PAGE_SHIFT = 12;

export class Memory implements MemoryReader {
  private pages: Map<number, Uint8Array> = new Map();

  private getPage(
    pageIndex: number,
    allocate: boolean = true
  ): Uint8Array | null {
    let page = this.pages.get(pageIndex);
    if (!page && allocate) {
      page = new Uint8Array(PAGE_SIZE);
      this.pages.set(pageIndex, page);
    }
    return page || null;
  }

  readByte(address: number): number {
    const pageIndex = address >>> PAGE_SHIFT;
    const offset = address & PAGE_MASK;
    const page = this.getPage(pageIndex, false);
    const val = page ? page[offset] : 0;
    return (val << 24) >> 24;
  }

  readByteUnsigned(address: number): number {
    const pageIndex = address >>> PAGE_SHIFT;
    const offset = address & PAGE_MASK;
    const page = this.getPage(pageIndex, false);
    return page ? page[offset] : 0;
  }

  writeByte(address: number, value: number): void {
    const pageIndex = address >>> PAGE_SHIFT;
    const offset = address & PAGE_MASK;
    const page = this.getPage(pageIndex, true)!;
    page[offset] = value & 0xff;
  }

  readHalf(address: number, signed: boolean = true): number {
    if ((address & 1) !== 0) {
      throw new Error(
        `Unaligned half-word read at address 0x${(address >>> 0).toString(16).padStart(8, "0")}`
      );
    }
    const b0 = this.readByteUnsigned(address);
    const b1 = this.readByteUnsigned(address + 1);
    const val = b0 | (b1 << 8); // Little-endian
    return signed ? (val << 16) >> 16 : val;
  }

  writeHalf(address: number, value: number): void {
    if ((address & 1) !== 0) {
      throw new Error(
        `Unaligned half-word write at address 0x${(address >>> 0).toString(16).padStart(8, "0")}`
      );
    }
    this.writeByte(address, value & 0xff);
    this.writeByte(address + 1, (value >> 8) & 0xff);
  }

  readWord(address: number): number {
    if ((address & 3) !== 0) {
      throw new Error(
        `Unaligned word read at address 0x${(address >>> 0).toString(16).padStart(8, "0")}`
      );
    }
    const b0 = this.readByteUnsigned(address);
    const b1 = this.readByteUnsigned(address + 1);
    const b2 = this.readByteUnsigned(address + 2);
    const b3 = this.readByteUnsigned(address + 3);
    return b0 | (b1 << 8) | (b2 << 16) | (b3 << 24) | 0;
  }

  readWordUnsigned(address: number): number {
    return this.readWord(address) >>> 0;
  }

  writeWord(address: number, value: number): void {
    if ((address & 3) !== 0) {
      throw new Error(
        `Unaligned word write at address 0x${(address >>> 0).toString(16).padStart(8, "0")}`
      );
    }
    this.writeByte(address, value & 0xff);
    this.writeByte(address + 1, (value >> 8) & 0xff);
    this.writeByte(address + 2, (value >> 16) & 0xff);
    this.writeByte(address + 3, (value >> 24) & 0xff);
  }

  writeBytes(address: number, bytes: number[]): void {
    for (let i = 0; i < bytes.length; i++) {
      this.writeByte(address + i, bytes[i]);
    }
  }

  readRange(startAddress: number, length: number): Uint8Array {
    const out = new Uint8Array(Math.max(0, length));
    const base = startAddress >>> 0;
    for (let i = 0; i < out.length; i++) {
      out[i] = this.readByteUnsigned((base + i) >>> 0);
    }
    return out;
  }

  readString(address: number, maxBytes: number = 65536): string {
    let result = "";
    for (let i = 0; i < maxBytes; i++) {
      const b = this.readByteUnsigned(address + i);
      if (b === 0) break;
      result += String.fromCharCode(b);
    }
    return result;
  }

  loadDataEntries(entries: DataSegmentEntry[]): void {
    for (const entry of entries) {
      this.writeBytes(entry.address, entry.bytes);
    }
  }

  reset(): void {
    this.pages.clear();
  }
}
