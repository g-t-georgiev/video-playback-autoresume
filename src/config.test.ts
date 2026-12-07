import { describe, expect, it } from "vite-plus/test";
import { isSupportedHost } from "./config";

describe("isSupportedHost", () => {
  it.each(["www.youtube.com", "m.youtube.com", "localhost", "127.0.0.1"])("allows %s", (host) => {
    expect(isSupportedHost(host)).toBe(true);
  });

  it.each(["example.com", "vimeo.com"])("rejects %s", (host) => {
    expect(isSupportedHost(host)).toBe(false);
  });
});
