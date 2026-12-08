import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vite-plus/test";
import { zip } from "./zip.ts";

/** Reads entries back through the central directory, like an unzipper does. */
function unzip(archive: Uint8Array): Map<string, string> {
  const buffer = Buffer.from(archive);
  const end = buffer.length - 22;
  expect(buffer.readUInt32LE(end)).toBe(0x06054b50);

  const entries = new Map<string, string>();
  let at = buffer.readUInt32LE(end + 16);
  for (let i = 0; i < buffer.readUInt16LE(end + 10); i++) {
    expect(buffer.readUInt32LE(at)).toBe(0x02014b50);
    const compressed = buffer.readUInt32LE(at + 20);
    const nameLength = buffer.readUInt16LE(at + 28);
    const local = buffer.readUInt32LE(at + 42);
    const name = buffer.toString("utf8", at + 46, at + 46 + nameLength);

    const dataStart = local + 30 + buffer.readUInt16LE(local + 26);
    const data = inflateRawSync(buffer.subarray(dataStart, dataStart + compressed));
    entries.set(name, data.toString("utf8"));
    at += 46 + nameLength;
  }
  return entries;
}

describe("zip", () => {
  it("stores every file, in folders, readable back", () => {
    const archive = zip(
      new Map<string, string | Uint8Array>([
        ["manifest.json", "{}\n"],
        ["icons/icon-16.png", new Uint8Array([1, 2, 3])],
      ]),
    );

    expect(unzip(archive)).toEqual(
      new Map([
        ["manifest.json", "{}\n"],
        ["icons/icon-16.png", "\u0001\u0002\u0003"],
      ]),
    );
  });

  it("uses forward slashes in paths", () => {
    expect([...unzip(zip(new Map([["icons\\a.txt", "a"]]))).keys()]).toEqual(["icons/a.txt"]);
  });

  it("is the same for the same files", () => {
    const files = new Map([["a.txt", "a"]]);
    expect(zip(files)).toEqual(zip(files));
  });
});
