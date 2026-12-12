import test from "node:test";
import assert from "node:assert/strict";
import {
  detect,
  frame,
  valid,
  projection,
} from "../src/lib/scanner/geometry.ts";
test("reject empty frames and detect a skewed page", () => {
  const data = new Uint8ClampedArray(40000);
  const img = { width: 100, height: 100, data };
  assert.equal(detect(img), null);
  for (let y = 10; y <= 90; y++)
    for (let x = 10; x < 90 - y * 0.2; x++)
      data.fill(235, (y * 100 + x) * 4, (y * 100 + x) * 4 + 4);
  const points = detect(img);
  assert.ok(valid(points));
  assert.ok(points[1].x > points[2].x);
  assert.ok(Math.abs(points[3].y - 0.9) < 0.02);
});
test("project all corners and reject crossed edges", () => {
  const q = frame();
  q[1].y = 0.17;
  q[2].x = 0.78;
  const [a, b, c, d, e, f, g, h] = projection(q);
  frame(0).forEach(({ x, y }, i) => {
    const z = g * x + h * y + 1;
    assert.ok(Math.abs((a * x + b * y + c) / z - q[i].x) < 1e-6);
    assert.ok(Math.abs((d * x + e * y + f) / z - q[i].y) < 1e-6);
  });
  assert.equal(valid([q[0], q[2], q[1], q[3]]), false);
});
