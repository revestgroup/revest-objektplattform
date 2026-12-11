import { describe, expect, test } from "bun:test";

import { md5 } from "./md5";

describe("MD5 (wie Drive md5Checksum)", () => {
  const t = (s: string) => md5(new TextEncoder().encode(s));
  test("Prüfwerte aus RFC 1321", () => {
    expect(t("")).toBe("d41d8cd98f00b204e9800998ecf8427e");
    expect(t("abc")).toBe("900150983cd24fb0d6963f7d28e17f72");
    expect(t("message digest")).toBe("f96b697d7cb7938d525a2f31aaf161d0");
    expect(t("1234567890".repeat(8))).toBe("57edf4a22be3c955ac49da2e2107b67a");
  });
});
