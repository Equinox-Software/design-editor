// Writes pixels as a PNG file.

import { crc32 } from "../../shared/crc32.ts";
import { deflateSync } from "node:zlib";

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const length = data.length;
  const body = new Uint8Array(4 + type.length + length);
  const view = new DataView(body.buffer);
  view.setUint32(0, length);
  for (let index = 0; index < 4; index += 1) body[4 + index] = type.charCodeAt(index);
  body.set(data, 8);
  const crcInput = body.subarray(4);
  const crc = new Uint8Array(4);
  new DataView(crc.buffer).setUint32(0, crc32(crcInput));
  return concat([body, crc]);
}

export function encodePng(width: number, height: number, rgba: Uint8ClampedArray): Uint8Array {
  const stride = width * 4;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  const compressed = deflateSync(raw, { level: 9 });
  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const header = new Uint8Array(13);
  const headerView = new DataView(header.buffer);
  headerView.setUint32(0, width);
  headerView.setUint32(4, height);
  header[8] = 8;
  header[9] = 6;
  return concat([signature, pngChunk("IHDR", header), pngChunk("IDAT", compressed), pngChunk("IEND", new Uint8Array())]);
}

export function base64Png(png: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let offset = 0; offset < png.length; offset += chunk) {
    binary += String.fromCharCode(...png.subarray(offset, offset + chunk));
  }
  return globalThis.btoa(binary);
}
