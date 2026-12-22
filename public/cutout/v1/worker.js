/* Takes the background off a product photo. In: {w, h, data: RGBA buffer}. Out: {w, h, data, good} or {error}. */
importScripts("ort.wasm.min.js");
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL("./", self.location.href).href;

const N = 320;
let session;
const load = () => (session ??= ort.InferenceSession.create(new URL("u2netp.onnx", self.location.href).href, { executionProviders: ["wasm"] }));

/** Mean over a (2r+1) square, with running sums. */
function box(src, w, h, r) {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  const k = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const o = y * w;
    let s = src[o] * (r + 1);
    for (let i = 0; i < r; i++) s += src[o + Math.min(i, w - 1)];
    for (let x = 0; x < w; x++) {
      s += src[o + Math.min(x + r, w - 1)];
      tmp[o + x] = s / k;
      s -= src[o + Math.max(x - r, 0)];
    }
  }
  for (let x = 0; x < w; x++) {
    let s = tmp[x] * (r + 1);
    for (let i = 0; i < r; i++) s += tmp[Math.min(i, h - 1) * w + x];
    for (let y = 0; y < h; y++) {
      s += tmp[Math.min(y + r, h - 1) * w + x];
      out[y * w + x] = s / k;
      s -= tmp[Math.max(y - r, 0) * w + x];
    }
  }
  return out;
}
/** Area-average resize of RGBA pixels to an n × n RGB square. */
function small(px, w, h, n) {
    const out = new Float32Array(n * n * 3);
    for (let y = 0; y < n; y++) {
      const ya = Math.min(h - 1, Math.floor((y * h) / n));
      const yb = Math.max(ya + 1, Math.min(h, Math.ceil(((y + 1) * h) / n)));
      for (let x = 0; x < n; x++) {
        const xa = Math.min(w - 1, Math.floor((x * w) / n));
        const xb = Math.max(xa + 1, Math.min(w, Math.ceil(((x + 1) * w) / n)));
        let r = 0;
        let g = 0;
        let b = 0;
        for (let j = ya; j < yb; j++)
          for (let i = xa; i < xb; i++) {
            const p = (j * w + i) * 4;
            r += px[p];
            g += px[p + 1];
            b += px[p + 2];
          }
        const c = (yb - ya) * (xb - xa);
        out.set([r / c, g / c, b / c], (y * n + x) * 3);
      }
    }
    return out;
}
const mul = (a, b) => a.map((v, i) => v * b[i]);

/** Keeps the product, drops loose specks far smaller than it. */
function mainParts(m) {
  const id = new Int32Array(N * N);
  const size = [0];
  const stack = [];
  for (let i = 0; i < m.length; i++) {
    if (id[i] || m[i] < 0.35) continue;
    const n = size.length;
    size.push(0);
    stack.push(i);
    id[i] = n;
    while (stack.length) {
      const p = stack.pop();
      size[n]++;
      const x = p % N;
      for (const q of [x > 0 ? p - 1 : -1, x < N - 1 ? p + 1 : -1, p - N, p + N]) {
        if (q < 0 || q >= m.length || id[q] || m[q] < 0.35) continue;
        id[q] = n;
        stack.push(q);
      }
    }
  }
  const top = Math.max(...size);
  const near = new Uint8Array(m.length);
  const R = 5;
  for (let i = 0; i < m.length; i++) {
    if (!id[i]) continue;
    if (size[id[i]] < top * 0.15) {
      m[i] = 0;
      continue;
    }
    const x = i % N;
    const y = (i / N) | 0;
    for (let v = Math.max(0, y - R); v <= Math.min(N - 1, y + R); v++) near.fill(1, v * N + Math.max(0, x - R), v * N + Math.min(N - 1, x + R) + 1);
  }
  // faint leftovers away from the product would show as dust and push it off the ground
  for (let i = 0; i < m.length; i++) if (!near[i]) m[i] = 0;
  // where the biggest thing stands, as a first guess for the admin's frame
  const big = size.indexOf(top);
  const b = [N, N, 0, 0];
  for (let i = 0; i < m.length; i++) {
    if (id[i] !== big || !top) continue;
    const x = i % N;
    const y = (i / N) | 0;
    b[0] = Math.min(b[0], x);
    b[1] = Math.min(b[1], y);
    b[2] = Math.max(b[2], x + 1);
    b[3] = Math.max(b[3], y + 1);
  }
  return top ? b.map((v) => v / N) : [0.15, 0.1, 0.85, 0.9];
}

/** Is everything behind the product one calm surface? */
function plain(src, m) {
  let n = 0;
  let busy = 0;
  for (let y = 0; y < N - 4; y++)
    for (let x = 0; x < N - 4; x++) {
      const i = y * N + x;
      if (m[i] > 0.03 || m[i + 4] > 0.03 || m[i + 4 * N] > 0.03) continue;
      n++;
      let d = 0;
      for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(src[i * 3 + c] - src[(i + 4) * 3 + c]), Math.abs(src[i * 3 + c] - src[(i + 4 * N) * 3 + c]));
      if (d > 14) busy++;
    }
  return n > 0.08 * N * N && busy < 0.06 * n;
}

/** Fills its own outline (no gaps between separate things) or has a short, smooth edge. */
function solid(m, area) {
  const on = (x, y) => x >= 0 && y >= 0 && x < N && y < N && m[y * N + x] > 0.5;
  const pts = [];
  let rim = 0;
  for (let x = 0; x < N; x++)
    for (let y = 0; y < N; y++) {
      if (!on(x, y)) continue;
      if (on(x - 1, y) && on(x + 1, y) && on(x, y - 1) && on(x, y + 1)) continue;
      rim++;
      pts.push([x, y]);
    }
  const half = (list) => {
    const h = [];
    for (const p of list) {
      while (h.length > 1) {
        const [a, b] = [h[h.length - 2], h[h.length - 1]];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        h.pop();
      }
      h.push(p);
    }
    return h.slice(0, -1);
  };
  const hull = [...half(pts), ...half(pts.slice().reverse())];
  let a2 = 0;
  hull.forEach((p, k) => {
    const q = hull[(k + 1) % hull.length];
    a2 += p[0] * q[1] - p[1] * q[0];
  });
  return area > 0.9 * (Math.abs(a2) / 2) || (4 * Math.PI * area) / (rim * rim) > 0.6;
}

self.onmessage = async (e) => {
  const { id, w, h, data } = e.data;
  try {
    const s = await load();
    const px = new Uint8ClampedArray(data);
    // the model looks at a 320 × 320 copy (average of the pixels under each cell)
    const src = small(px, w, h, N);
    const input = new Float32Array(3 * N * N);
    const mean = [0.485, 0.456, 0.406];
    const std = [0.229, 0.224, 0.225];
    for (let i = 0; i < N * N; i++) for (let c = 0; c < 3; c++) input[c * N * N + i] = (src[i * 3 + c] / 255 - mean[c]) / std[c];
    const res = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, N, N]) });
    const m = Float32Array.from(res[s.outputNames[0]].data.subarray(0, N * N));
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of m) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    for (let i = 0; i < m.length; i++) m[i] = (m[i] - lo) / (hi - lo || 1);
    const frame = mainParts(m);

    // is it one clear product, or a scene with people, food and boxes?
    let area = 0;
    let unsure = 0;
    let edge = 0;
    for (let i = 0; i < m.length; i++) {
      if (m[i] > 0.5) area++;
      if (m[i] > 0.15 && m[i] < 0.85) unsure++;
      const x = i % N;
      const y = (i / N) | 0;
      if ((x < 3 || y < 3 || x > N - 4 || y > N - 4) && m[i] > 0.5) edge++;
    }
    const sure = area > 0.05 * N * N && area < 0.82 * N * N && unsure < 0.4 * area && edge < 0.12 * (12 * N);
    // a studio photo is trusted; in a busy scene only one solid, simple shape is (people, food
    // and boxes around the product make a ragged outline), otherwise the photo stays as it is
    const good = sure && (plain(src, m) || solid(m, area));

    // back to full size, with the edges following the photo itself (guided filter)
    const a = new Float32Array(w * h);
    const g = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const fy = Math.min(N - 1, Math.max(0, ((y + 0.5) * N) / h - 0.5));
      const y0 = fy | 0;
      const y1 = Math.min(N - 1, y0 + 1);
      for (let x = 0; x < w; x++) {
        const fx = Math.min(N - 1, Math.max(0, ((x + 0.5) * N) / w - 0.5));
        const x0 = fx | 0;
        const x1 = Math.min(N - 1, x0 + 1);
        const dx = fx - x0;
        const dy = fy - y0;
        const i = y * w + x;
        a[i] = (m[y0 * N + x0] * (1 - dx) + m[y0 * N + x1] * dx) * (1 - dy) + (m[y1 * N + x0] * (1 - dx) + m[y1 * N + x1] * dx) * dy;
        g[i] = (px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114) / 255;
      }
    }
    const r = 8;
    const mg = box(g, w, h, r);
    const ma = box(a, w, h, r);
    const gg = box(mul(g, g), w, h, r);
    const ga = box(mul(g, a), w, h, r);
    const A = new Float32Array(w * h);
    const B = new Float32Array(w * h);
    for (let i = 0; i < A.length; i++) {
      A[i] = (ga[i] - mg[i] * ma[i]) / (gg[i] - mg[i] * mg[i] + 1e-4);
      B[i] = ma[i] - A[i] * mg[i];
    }
    const ba = box(A, w, h, r);
    const bb = box(B, w, h, r);
    let x0 = w;
    let y0 = h;
    let x1 = -1;
    let y1 = -1;
    for (let i = 0; i < g.length; i++) {
      let q = Math.min(1, Math.max(0, (ba[i] * g[i] + bb[i] - 0.3) / 0.45));
      // the photo only decides near the outline: no holes inside the product, no crumbs outside it
      q = Math.max(q, Math.min(1, (a[i] - 0.75) / 0.2));
      q = Math.min(q, Math.max(0, (a[i] - 0.08) / 0.3));
      px[i * 4 + 3] = q < 0.04 ? 0 : q * 255;
      if (q > 0.2) {
        const x = i % w;
        const y = (i / w) | 0;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    if (x1 < x0) return self.postMessage({ id, error: "empty" });
    // cut to the product itself, so every product stands at the same size on the stage
    x0 = Math.max(0, x0 - 4);
    y0 = Math.max(0, y0 - 4);
    const cw = Math.min(w, x1 + 5) - x0;
    const ch = Math.min(h, y1 + 5) - y0;
    const out = new Uint8ClampedArray(cw * ch * 4);
    for (let y = 0; y < ch; y++) out.set(px.subarray(((y0 + y) * w + x0) * 4, ((y0 + y) * w + x0 + cw) * 4), y * cw * 4);
    self.postMessage({ id, w: cw, h: ch, data: out.buffer, good, frame, stats: { area: area / N / N, unsure: unsure / area, edge: edge / (12 * N) } }, [out.buffer]);
  } catch (err) {
    self.postMessage({ id, error: String((err && err.message) || err) });
  }
};
