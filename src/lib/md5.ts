/**
 * MD5 einer Datei — dieselbe Prüfsumme, die Google Drive als `md5Checksum` liefert.
 * Nur zum Wiedererkennen gleicher Dokumente (Dublettenwarnung), nicht für Sicherheit.
 * Der Browser hat MD5 nicht in `crypto.subtle`, daher hier selbst (RFC 1321).
 */

const S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14,
  20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6,
  10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];
const K = Array.from(
  { length: 64 },
  (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0,
);

export function md5(daten: Uint8Array): string {
  const laenge = daten.length;
  const bloecke = ((laenge + 8) >>> 6) + 1;
  const puffer = new Uint8Array(bloecke * 64);
  puffer.set(daten);
  puffer[laenge] = 0x80;
  const sicht = new DataView(puffer.buffer);
  // Länge in Bit, little-endian, 64 Bit.
  sicht.setUint32(puffer.length - 8, (laenge * 8) >>> 0, true);
  sicht.setUint32(puffer.length - 4, Math.floor(laenge / 0x20000000), true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;
  const m = new Uint32Array(16);
  for (let off = 0; off < puffer.length; off += 64) {
    for (let j = 0; j < 16; j++) m[j] = sicht.getUint32(off + j * 4, true);
    let a = a0;
    let b = b0;
    let c = c0;
    let d = d0;
    for (let i = 0; i < 64; i++) {
      let f: number;
      let g: number;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) % 16;
      }
      const summe = (a + f + K[i] + m[g]) >>> 0;
      a = d;
      d = c;
      c = b;
      b = (b + ((summe << S[i]) | (summe >>> (32 - S[i])))) >>> 0;
    }
    a0 = (a0 + a) >>> 0;
    b0 = (b0 + b) >>> 0;
    c0 = (c0 + c) >>> 0;
    d0 = (d0 + d) >>> 0;
  }
  const aus = new DataView(new ArrayBuffer(16));
  [a0, b0, c0, d0].forEach((w, i) => aus.setUint32(i * 4, w, true));
  return Array.from(new Uint8Array(aus.buffer), (x) => x.toString(16).padStart(2, "0")).join("");
}

export async function md5Datei(datei: Blob): Promise<string> {
  return md5(new Uint8Array(await datei.arrayBuffer()));
}
