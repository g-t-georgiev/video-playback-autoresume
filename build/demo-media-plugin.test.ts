// @vitest-environment node
import type { ServerResponse } from "node:http";
import { describe, expect, it } from "vite-plus/test";
import { sendWithRanges } from "./demo-media-plugin";

const body = Uint8Array.from({ length: 100 }, (_, i) => i);

function send(range?: string) {
  const headers: Record<string, string> = {};
  const res = {
    statusCode: 200,
    body: undefined as Uint8Array | undefined,
    setHeader: (name: string, value: string) => void (headers[name.toLowerCase()] = value),
    end: (chunk?: Uint8Array) => void (res.body = chunk),
  };
  sendWithRanges(body, range, res as unknown as ServerResponse);
  return { status: res.statusCode, headers, body: res.body };
}

describe("sendWithRanges", () => {
  it("sends the whole body without a Range header", () => {
    const res = send();

    expect(res.status).toBe(200);
    expect(res.headers["accept-ranges"]).toBe("bytes");
    expect(res.headers["content-length"]).toBe("100");
    expect(res.body).toEqual(body);
  });

  it.each([
    ["bytes=0-9", 0, 9],
    ["bytes=90-", 90, 99],
    ["bytes=-5", 95, 99],
    ["bytes=50-500", 50, 99],
  ])("serves %s as 206 %i-%i", (range, start, end) => {
    const res = send(range);

    expect(res.status).toBe(206);
    expect(res.headers["content-range"]).toBe(`bytes ${start}-${end}/100`);
    expect(res.headers["content-length"]).toBe(String(end - start + 1));
    expect(res.body).toEqual(body.subarray(start, end + 1));
  });

  it("rejects unsatisfiable ranges with 416", () => {
    const res = send("bytes=200-300");

    expect(res.status).toBe(416);
    expect(res.headers["content-range"]).toBe("bytes */100");
  });
});
