import test from 'node:test';
import assert from 'node:assert/strict';
import { placeLabels } from '../src/universe.js';

const W = 720, H = 420;
const sun = { x: W / 2, y: H / 2, r: 28 };
const avoidRects = [{ x: W / 2 - 34, y: H / 2 + 34, w: 68, h: 16 }, { x: 0, y: H - 62, w: W, h: 62 }];
const options = { width: W, height: H, avoidCircles: [sun], avoidRects };
const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const rectOf = (spec, spot) => ({ x: spot.x - spec.w / 2, y: spot.y - spec.h / 2, w: spec.w, h: spec.h });
function rng(seed) { let s = seed; return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; }

test('placed labels never overlap each other, the sun, its label, the hint band or the canvas edge', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const random = rng(seed);
    const specs = Array.from({ length: 7 }, (_, i) => ({
      id: `p${i}`, x: 40 + random() * (W - 80), y: 30 + random() * (H - 110), r: 6 + random() * 6,
      w: 50 + random() * 60, h: 13, priority: random(), force: false
    }));
    const placements = placeLabels(specs, options);
    const rects = specs.filter(s => placements.has(s.id)).map(s => ({ id: s.id, rect: rectOf(s, placements.get(s.id)) }));
    for (let i = 0; i < rects.length; i++) {
      const { rect } = rects[i];
      assert.ok(rect.x >= 0 && rect.x + rect.w <= W && rect.y >= 0 && rect.y + rect.h <= H, `seed ${seed}: label off canvas`);
      for (const a of avoidRects) assert.ok(!hit(rect, a), `seed ${seed}: label overlaps reserved area`);
      const nx = Math.max(rect.x, Math.min(sun.x, rect.x + rect.w)), ny = Math.max(rect.y, Math.min(sun.y, rect.y + rect.h));
      assert.ok((nx - sun.x) ** 2 + (ny - sun.y) ** 2 >= sun.r ** 2, `seed ${seed}: label overlaps sun`);
      for (let j = i + 1; j < rects.length; j++) assert.ok(!hit(rect, rects[j].rect), `seed ${seed}: ${rects[i].id} overlaps ${rects[j].id}`);
    }
  }
});

test('a planet next to the sun gets its label moved clear of the sun instead of hidden under it', () => {
  const spec = { id: 'near', x: sun.x - 40, y: sun.y - 6, r: 9, w: 70, h: 13, priority: 1, force: false };
  const spot = placeLabels([spec], options).get('near');
  assert.ok(spot, 'label should find a free position');
  assert.ok(!hit(rectOf(spec, spot), { x: sun.x - sun.r, y: sun.y - sun.r, w: sun.r * 2, h: sun.r * 2 }));
});

test('two planets stacked on one spot still get two separate labels when there is room', () => {
  const a = { id: 'a', x: 150, y: 120, r: 8, w: 70, h: 13, priority: 2, force: false };
  const b = { id: 'b', x: 150, y: 120, r: 8, w: 70, h: 13, priority: 1, force: false };
  const p = placeLabels([a, b], options);
  assert.equal(p.size, 2);
  assert.ok(!hit(rectOf(a, p.get('a')), rectOf(b, p.get('b'))));
});

test('forced (hovered or selected) labels are always shown, others yield to them', () => {
  const blocked = { id: 'x', x: W / 2, y: H / 2, r: 9, w: 70, h: 13, priority: 1, force: true };
  assert.ok(placeLabels([blocked], options).has('x'), 'forced label must appear');
  const crowd = Array.from({ length: 40 }, (_, i) => ({ id: `c${i}`, x: 100 + (i % 8) * 70, y: 40 + Math.floor(i / 8) * 40, r: 8, w: 60, h: 13, priority: 0, force: false }));
  const out = placeLabels(crowd, options);
  assert.ok(out.size < crowd.length, 'crowded labels are dropped rather than overlapping');
});

test('placement is deterministic and does not mutate its input', () => {
  const specs = [{ id: 'a', x: 100, y: 100, r: 8, w: 60, h: 13, priority: 1, force: false }, { id: 'b', x: 400, y: 200, r: 8, w: 60, h: 13, priority: 0, force: false }];
  const copy = JSON.stringify(specs);
  assert.deepEqual([...placeLabels(specs, options)], [...placeLabels(specs, options)]);
  assert.equal(JSON.stringify(specs), copy);
});
