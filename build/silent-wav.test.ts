// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { createSilentWav } from "./silent-wav";

const text = (bytes: Uint8Array, start: number, length: number) =>
  String.fromCharCode(...bytes.subarray(start, start + length));

describe("createSilentWav", () => {
  const wav = createSilentWav(2);
  const view = new DataView(wav.buffer);

  it("writes a valid RIFF/WAVE header for 8 kHz 8-bit mono PCM", () => {
    expect(text(wav, 0, 4)).toBe("RIFF");
    expect(text(wav, 8, 8)).toBe("WAVEfmt ");
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // mono
    expect(view.getUint32(24, true)).toBe(8_000);
    expect(view.getUint16(34, true)).toBe(8);
    expect(text(wav, 36, 4)).toBe("data");
  });

  it("sizes the chunks to the requested duration", () => {
    expect(wav.byteLength).toBe(44 + 16_000);
    expect(view.getUint32(4, true)).toBe(wav.byteLength - 8);
    expect(view.getUint32(40, true)).toBe(16_000);
  });

  it("contains only silence", () => {
    expect(wav.subarray(44).every((sample) => sample === 128)).toBe(true);
  });
});
