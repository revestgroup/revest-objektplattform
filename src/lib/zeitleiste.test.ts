import { describe, expect, test } from "bun:test";

import { alsZeitraum, griffAn, gezogen, neuerBlock } from "./zeitleiste";

const t = (h: number, m = 0, tag = 13) => new Date(2026, 10, tag, h, m).getTime();
const fensterTag = { von: t(7), bis: t(20) }; // 13 Stunden
const fensterWoche = {
  von: new Date(2026, 10, 9).getTime(),
  bis: new Date(2026, 10, 16).getTime(),
};

describe("Zeitleiste", () => {
  test("Griff: Rand verlängert, Mitte verschiebt", () => {
    expect(griffAn(3, 100)).toBe("anfang");
    expect(griffAn(96, 100)).toBe("ende");
    expect(griffAn(50, 100)).toBe("mitte");
    expect(griffAn(3, 20)).toBe("mitte");
  });

  test("Verschieben im Viertelstundenraster, Dauer bleibt", () => {
    // 1/13 der Breite = 1 Stunde; 0.1 Stunde → gerundet auf 0
    const z = gezogen(t(9), t(10), "mitte", 1 / 13 + 0.1 / 13, fensterTag, "tag");
    expect([z.start, z.ende]).toEqual([t(10), t(11)]);
    const v = gezogen(t(9), t(10), "mitte", 0.3 / 13, fensterTag, "tag");
    expect(v.start).toBe(t(9, 15));
  });

  test("Verlängern und Kürzen, mindestens eine Viertelstunde", () => {
    expect(gezogen(t(9), t(10), "ende", 0.5 / 13, fensterTag, "tag").ende).toBe(t(10, 30));
    expect(gezogen(t(9), t(10), "anfang", -0.25 / 13, fensterTag, "tag").start).toBe(t(8, 45));
    expect(gezogen(t(9), t(10), "ende", -5 / 13, fensterTag, "tag").ende).toBe(t(9, 15));
  });

  test("Woche: ganze Tage", () => {
    const z = gezogen(t(9, 0, 10), t(10, 0, 10), "mitte", 1 / 7, fensterWoche, "woche");
    expect(new Date(z.start).getDate()).toBe(11);
    expect(new Date(z.start).getHours()).toBe(9);
    expect(z.ende - z.start).toBe(3_600_000);
  });

  test("Neuer Block an der Klickstelle, eine Stunde", () => {
    const b = neuerBlock((9.6 - 7) / 13, fensterTag, "tag");
    expect([b.start, b.ende]).toEqual([t(9, 30), t(10, 30)]);
    expect(alsZeitraum(b)).toEqual({ beginn: "2026-11-13T09:30", ende: "2026-11-13T10:30" });
    const w = neuerBlock(2.5 / 7, fensterWoche, "woche");
    expect(alsZeitraum(w).beginn).toBe("2026-11-11T09:00");
    expect(neuerBlock(1, fensterTag, "tag").ende).toBe(t(20));
  });
});
