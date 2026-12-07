import test from 'node:test';
import { galaxyWorkspaces } from '../src/registry.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSphericalLayout, project3DPoint, movePointInCameraPlane, movePointInCameraDepth } from '../src/universe.js';
import { normalizeState } from '../src/storage.js';
import { DEFAULT_STATE } from '../src/data.js';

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

test('saved project positions are restored in the 3D layout', () => {
  const layout = buildSphericalLayout([
    { id: 'placed', position: { x: 1, y: -0.5, z: 0.25 }, rotation: 1.2, tilt: -0.4 },
  ], 800, 600);
  const base = 600 * 0.29;

  assert.equal(layout[0].x, base);
  assert.equal(layout[0].y, -base * 0.5);
  assert.equal(layout[0].z, base * 0.25);
  assert.equal(layout[0].rotation, 1.2);
  assert.equal(layout[0].tilt, -0.4);
});

test('camera-plane dragging moves a planet by the same screen-space distance', () => {
  const point = { x: 42, y: 18, z: -31 };
  const yaw = 0.48;
  const pitch = -0.22;
  const camera = { distance: 900, focal: 500, centerX: 250, centerY: 180 };
  const before = project3DPoint(point, yaw, pitch, camera.distance, camera.focal, camera.centerX, camera.centerY);
  const moved = movePointInCameraPlane(point, 24, -13, yaw, pitch, before.scale);
  const after = project3DPoint(moved, yaw, pitch, camera.distance, camera.focal, camera.centerX, camera.centerY);

  assert.ok(Math.abs((after.x - before.x) - 24) < 1e-8);
  assert.ok(Math.abs((after.y - before.y) + 13) < 1e-8);
  assert.ok(Math.abs(after.z - before.z) < 1e-8);
});

test('depth movement brings a planet closer along the camera axis', () => {
  const point = { x: 42, y: 18, z: -31 };
  const before = project3DPoint(point, 0.48, -0.22, 900, 500, 250, 180);
  const moved = movePointInCameraDepth(point, 35, 0.48, -0.22);
  const after = project3DPoint(moved, 0.48, -0.22, 900, 500, 250, 180);

  assert.ok(after.z > before.z);
  assert.ok(after.scale > before.scale);
});

test('3D position and rotation survive local backup normalization', () => {
  const project = {
    ...DEFAULT_STATE.projects[0],
    position: { x: 1.2, y: -0.5, z: 3.4 },
    rotation: Math.PI * 3,
    tilt: -0.6,
  };
  const normalized = normalizeState({ ...DEFAULT_STATE, projects: [project] });
  const saved = normalized.projects[0];

  assert.deepEqual(saved.position, { x: 1.2, y: -0.5, z: 2.25 });
  assert.ok(Math.abs(saved.rotation - Math.PI) < 1e-10);
  assert.equal(saved.tilt, -0.6);
});

test('compact Overview galaxy restores its own saved 3D positions at compact scale', () => {
  const layout = buildSphericalLayout([
    { id: 'overview-world', position: { x: 0.8, y: -0.25, z: 1.1 }, rotation: 0.7, tilt: 0.2 },
  ], 420, 335, true);
  const base = 335 * 0.245;

  assert.equal(layout[0].x, base * 0.8);
  assert.equal(layout[0].y, base * -0.25);
  assert.equal(layout[0].z, base * 1.1);
  assert.equal(layout[0].rotation, 0.7);
  assert.equal(layout[0].tilt, 0.2);
});

test('Overview solar system uses the shared 3D canvas engine with seven routed worlds',()=>{
  const source=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
  assert.match(source,/solarSystem:true/);
  assert.match(source,/galaxyWorkspaces\(\)/);
  assert.deepEqual(galaxyWorkspaces().map(world=>world.id),['prince-os','engineering','lumen','little-universe','lab','timeline','vault']);
});
