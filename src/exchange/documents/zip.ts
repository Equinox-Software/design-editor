// Several files as one download: a ZIP archive whose entries are not compressed.

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Numbers of two or four bytes, the lowest byte first. */
function record(...fields: Array<[value: number, size: 2 | 4]>): Uint8Array {
  return Uint8Array.from(fields.flatMap(([value, size]) => Array.from({ length: size }, (_, index) => (value >>> (8 * index)) & 0xff)));
}

const NAMES_ARE_UTF8 = 0x0800;
/** 1 January 1980, the first day ZIP knows, so the same files make the same archive. */
const NO_DATE = 0x0021;

export function zipFiles(files: ReadonlyArray<{ name: string; text: string }>): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const index: Uint8Array[] = [];
  let offset = 0;
  for (const { name, text } of files) {
    const [title, data] = [encoder.encode(name), encoder.encode(text)];
    const shared: Array<[number, 2 | 4]> = [
      [20, 2],
      [NAMES_ARE_UTF8, 2],
      [0, 2],
      [0, 2],
      [NO_DATE, 2],
      [crc32(data), 4],
      [data.length, 4],
      [data.length, 4],
      [title.length, 2],
      [0, 2],
    ];
    const head = record([0x04034b50, 4], ...shared);
    index.push(record([0x02014b50, 4], [20, 2], ...shared, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]), title);
    parts.push(head, title, data);
    offset += head.length + title.length + data.length;
  }
  const indexSize = index.reduce((size, part) => size + part.length, 0);
  const all = [...parts, ...index, record([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [indexSize, 4], [offset, 4], [0, 2])];
  const archive = new Uint8Array(all.reduce((size, part) => size + part.length, 0));
  let at = 0;
  for (const part of all) {
    archive.set(part, at);
    at += part.length;
  }
  return archive;
}
