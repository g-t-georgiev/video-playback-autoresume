import { describe, expect, it } from "vite-plus/test";
import { isSupportedHost } from "./config";

describe("isSupportedHost", () => {
  it.each(["youtube.com", "www.youtube.com", "m.youtube.com", "localhost", "127.0.0.1"])(
    "allows %s",
    (host) => {
      expect(isSupportedHost(host)).toBe(true);
    },
  );

  it.each(["example.com", "vimeo.com", "notyoutube.com", "youtube.com.evil.example"])(
    "rejects %s",
    (host) => {
      expect(isSupportedHost(host)).toBe(false);
    },
  );
});
