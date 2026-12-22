// SHA-256 síncrono (FIPS 180-4), igual no servidor e no navegador.
const primos = [];
for (let n = 2; primos.length < 64; n++) if (primos.every((p) => n % p)) primos.push(n);
const frac = (x) => Math.floor((x - Math.floor(x)) * 2 ** 32) >>> 0;
const H0 = primos.slice(0, 8).map((p) => frac(Math.sqrt(p)));
const K = primos.map((p) => frac(Math.cbrt(p)));
const rot = (x, n) => (x >>> n) | (x << (32 - n));

export function sha256(texto) {
  const b = new TextEncoder().encode(texto);
  const buf = new Uint8Array(((b.length + 8) >> 6 << 6) + 64);
  buf.set(b); buf[b.length] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(buf.length - 8, Math.floor((b.length * 8) / 2 ** 32));
  dv.setUint32(buf.length - 4, (b.length * 8) >>> 0);
  const H = [...H0], w = new Uint32Array(64);
  for (let o = 0; o < buf.length; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = w[i - 16] + s0 + w[i - 7] + s1;
    }
    let [a, c, d, e, f, g, h, k] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (k + (rot(f, 6) ^ rot(f, 11) ^ rot(f, 25)) + ((f & g) ^ (~f & h)) + K[i] + w[i]) | 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & c) ^ (a & d) ^ (c & d))) | 0;
      k = h; h = g; g = f; f = (e + t1) | 0; e = d; d = c; c = a; a = (t1 + t2) | 0;
    }
    [a, c, d, e, f, g, h, k].forEach((v, i) => { H[i] = (H[i] + v) | 0; });
  }
  return H.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
}
