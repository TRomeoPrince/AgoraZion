import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSphericalLayout, project3DPoint } from '../src/universe.js';

test('project layout distributes worlds through three-dimensional space', () => {
  const projects = Array.from({ length: 9 }, (_, index) => ({ id: 'world-' + index, name: 'World ' + index }));
  const layout = buildSphericalLayout(projects, 800, 600);

  assert.equal(layout.length, projects.length);
  assert.ok(layout.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z)));
  assert.ok(layout.some((point) => point.z > 0));
  assert.ok(layout.some((point) => point.z < 0));
  assert.ok(layout.some((point) => point.y > 0));
  assert.ok(layout.some((point) => point.y < 0));
});

test('project layout remains stable and supports compact canvases', () => {
  const projects = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const first = buildSphericalLayout(projects, 420, 280, true);
  const second = buildSphericalLayout(projects, 420, 280, true);

  assert.deepEqual(first, second);
  assert.ok(first.every((point) => point.radius < 8));
});

test('perspective projection makes nearer worlds appear larger', () => {
  const near = project3DPoint({ x: 0, y: 0, z: 100 }, 0, 0, 500, 500, 250, 180);
  const far = project3DPoint({ x: 0, y: 0, z: -100 }, 0, 0, 500, 500, 250, 180);

  assert.ok(near.scale > far.scale);
  assert.equal(near.x, 250);
  assert.equal(near.y, 180);
  assert.ok(near.z > far.z);
});

test('camera rotation changes a world position on screen', () => {
  const point = { x: 80, y: 20, z: -35 };
  const still = project3DPoint(point, 0, 0, 500, 500, 250, 180);
  const rotated = project3DPoint(point, 0.7, 0.25, 500, 500, 250, 180);

  assert.notEqual(rotated.x, still.x);
  assert.notEqual(rotated.y, still.y);
});
