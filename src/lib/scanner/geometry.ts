export type Point = { x: number; y: number };
export type Quad = Point[];
export const frame = (m = 0.06): Quad => [
  { x: m, y: m },
  { x: 1 - m, y: m },
  { x: 1 - m, y: 1 - m },
  { x: m, y: 1 - m },
];
export const clamp = (n: number) => Math.max(0, Math.min(1, n));
export function valid(q: Quad) {
  return (
    q.length === 4 &&
    q.every(({ x, y }, i) => {
      const b = q[(i + 1) % 4],
        c = q[(i + 2) % 4];
      return (
        clamp(x) === x &&
        clamp(y) === y &&
        (b.x - x) * (c.y - y) - (b.y - y) * (c.x - x) > 0.002
      );
    })
  );
}

// Find connected paper regions on both sides of an adaptive luminance threshold.
// Extreme diagonal projections propose corners. Reject blobs that do not fill a quad.
export function detect({
  data,
  width: w,
  height: h,
}: Pick<ImageData, "data" | "width" | "height">) {
  const size = w * h,
    lum = new Uint8Array(size),
    hist = new Uint32Array(256);
  let sum = 0;
  for (let i = 0; i < size; i++) {
    const v = (lum[i] =
      (data[4 * i] * 77 + data[4 * i + 1] * 150 + data[4 * i + 2] * 29) >> 8);
    hist[v]++;
    sum += v;
  }
  let max = 0,
    cut = 0,
    count = 0,
    total = 0;
  for (let i = 0; i < 255; i++) {
    count += hist[i];
    total += hist[i] * i;
    if (!count || count === size) continue;
    const score =
      count *
      (size - count) *
      (total / count - (sum - total) / (size - count)) ** 2;
    if (score > max) {
      max = score;
      cut = i;
    }
  }
  if (max < size * size * 36) return null;
  const visited = new Uint8Array(size),
    queue = new Int32Array(size);
  let best: Quad | null = null,
    quality = 0.09;
  for (let start = 0; start < size; start++) {
    if (visited[start]) continue;
    const bright = lum[start] > cut;
    let tail = 1,
      edge = 0;
    queue[0] = start;
    visited[start] = 1;
    const points = [0, 0, 0, 0],
      values = [-Infinity, -Infinity, -Infinity, -Infinity];
    for (let head = 0; head < tail; head++) {
      const i = queue[head],
        x = i % w,
        y = Math.floor(i / w);
      if (!x || !y || x === w - 1 || y === h - 1) edge++;
      for (let d = 0; d < 4; d++) {
        const v = d === 0 ? -x - y : d === 1 ? x - y : d === 2 ? x + y : y - x;
        if (v > values[d]) {
          values[d] = v;
          points[d] = i;
        }
        if ((d === 0 && !x) || (d === 1 && x === w - 1)) continue;
        const j = i + [-1, 1, -w, w][d];
        if (j >= 0 && j < size && !visited[j] && lum[j] > cut === bright) {
          visited[j] = 1;
          queue[tail++] = j;
        }
      }
    }
    if (tail < size * 0.065 || edge > (w + h) * 0.12) continue;
    const q = points.map((i) => ({
      x: (i % w) / (w - 1),
      y: Math.floor(i / w) / (h - 1),
    }));
    if (!valid(q)) continue;
    const area =
      q.reduce(
        (s, p, i) => s + p.x * q[(i + 1) % 4].y - p.y * q[(i + 1) % 4].x,
        0,
      ) / 2;
    const fill = tail / (size * area);
    if (fill < 0.6 || fill > 1.15) continue;
    const score = area * (1 - Math.abs(1 - fill)) * (bright ? 1 : 0.85);
    if (score > quality) {
      quality = score;
      best = q;
    }
  }
  return best;
}

// Inverse homography from unit square to source quadrilateral.
export function projection([a, b, c, d]: Quad) {
  const dx = b.x - c.x,
    dy = b.y - c.y,
    ex = d.x - c.x,
    ey = d.y - c.y;
  const sx = a.x - b.x + c.x - d.x,
    sy = a.y - b.y + c.y - d.y;
  const det = dx * ey - ex * dy;
  const g = (sx * ey - ex * sy) / det,
    h = (dx * sy - sx * dy) / det;
  return [
    b.x - a.x + g * b.x,
    d.x - a.x + h * d.x,
    a.x,
    b.y - a.y + g * b.y,
    d.y - a.y + h * d.y,
    a.y,
    g,
    h,
  ];
}
export function warp(
  src: ImageData,
  q: Quad,
  ratio: number,
  mode: string,
  turn = 0,
) {
  if (!valid(q)) throw Error("四隅の位置を調整してください");
  const { width: w, height: h, data } = src;
  const sides = q.map((p, i) =>
    Math.hypot((p.x - q[(i + 1) % 4].x) * w, (p.y - q[(i + 1) % 4].y) * h),
  );
  const width = Math.max(sides[0], sides[2]),
    height = Math.max(sides[1], sides[3]);
  const aspect = ratio || width / height;
  const W = Math.max(
    2,
    Math.round(
      Math.min(
        4096,
        4096 * aspect,
        Math.sqrt(Math.min(width * height, 10000000) * aspect),
      ),
    ),
  );
  const H = Math.max(2, Math.round(W / aspect));
  const out = new Uint8ClampedArray(W * H * 4);
  const [a, b, c, d, e, f, g, k] = projection(q);
  const enhance = mode === "影を軽減" || mode === "文字を強調";
  // A low-resolution illumination map estimates the local paper color.
  const stride = Math.max(8, Math.ceil(Math.max(w, h) / 48)),
    cols = Math.ceil(w / stride),
    rows = Math.ceil(h / stride);
  const paper = new Uint8Array(cols * rows);
  if (enhance)
    for (let y = 0; y < h; y += 2)
      for (let x = 0; x < w; x += 2) {
        const o = 4 * (y * w + x),
          idx = Math.floor(y / stride) * cols + Math.floor(x / stride);
        paper[idx] = Math.max(
          paper[idx],
          (data[o] + 2 * data[o + 1] + data[o + 2]) / 4,
        );
      }
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const u = i / (W - 1),
        v = j / (H - 1),
        z = 1 + g * u + k * v;
      const x = clamp((a * u + b * v + c) / z) * (w - 1),
        y = clamp((d * u + e * v + f) / z) * (h - 1);
      const l = Math.floor(x),
        t = Math.floor(y),
        rx = x - l,
        ry = y - t;
      const p = 4 * (t * w + l),
        r = l === w - 1 ? 0 : 4,
        s = t === h - 1 ? 0 : 4 * w,
        // Rotate while writing the projected pixels to avoid another full-size buffer.
        o =
          4 *
          (turn === 90
            ? i * H + H - 1 - j
            : turn === 180
              ? W * H - 1 - (j * W + i)
              : turn === 270
                ? (W - 1 - i) * H + j
                : j * W + i);
      let gain = 1;
      if (enhance) {
        const cx = Math.max(0, x / stride - 0.5),
          cy = Math.max(0, y / stride - 0.5);
        const col = Math.floor(cx),
          row = Math.floor(cy),
          nx = Math.min(cols - 1, col + 1),
          ny = Math.min(rows - 1, row + 1);
        const fx = cx - col,
          fy = cy - row;
        const level =
          (paper[row * cols + col] * (1 - fx) + paper[row * cols + nx] * fx) *
            (1 - fy) +
          (paper[ny * cols + col] * (1 - fx) + paper[ny * cols + nx] * fx) * fy;
        gain = 255 / Math.max(100, level);
      }
      for (let ch = 0; ch < 3; ch++) {
        const n = p + ch;
        const val =
          (data[n] * (1 - rx) + data[n + r] * rx) * (1 - ry) +
          (data[n + s] * (1 - rx) + data[n + s + r] * rx) * ry;
        out[o + ch] =
          mode === "文字を強調"
            ? (val * gain - 183) * 2.1 + 192
            : mode === "補正"
              ? (val - 110) * 1.28 + 126
              : val * gain;
      }
      if (mode === "白黒" || mode === "グレー") {
        const gray = out[o] * 0.299 + out[o + 1] * 0.587 + out[o + 2] * 0.114;
        out[o] =
          out[o + 1] =
          out[o + 2] =
            mode === "白黒" ? (gray > 154 ? 255 : 0) : gray;
      }
      out[o + 3] = 255;
    }
  return turn === 90 || turn === 270
    ? new ImageData(out, H, W)
    : new ImageData(out, W, H);
}
