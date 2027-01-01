import { describe, expect, it } from "vitest";

import { parseDeviceLabel } from "../../../../../src/domains/user/application/device-info";

describe("parseDeviceLabel", () => {
  it.each([
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
      "Chrome · Windows",
    ],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      "Mobile Safari · iOS",
    ],
    ["Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0", "Firefox · Linux"],
  ])("names the browser and the system", (userAgent, label) => {
    expect(parseDeviceLabel(userAgent)).toBe(label);
  });

  it("has no label without a recognisable User-Agent", () => {
    expect(parseDeviceLabel(undefined)).toBeNull();
    expect(parseDeviceLabel("  ")).toBeNull();
    expect(parseDeviceLabel("curl")).toBeNull();
  });
});
