import { CATEGORIES } from './data.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const wrapAngle = value => ((value % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);

// The Overview and full Universe share one camera, so moving between them feels continuous.
export const SHARED_UNIVERSE_VIEW = { yaw: -0.48, pitch: 0.24, zoom: 1, mode: 'move' };

/** Build a stable spherical arrangement for the projects in a constellation. */
export function buildSphericalLayout(projects, width, height, compact = false) {
  const smallest = Math.max(1, Math.min(width, height));
  const base = smallest * (compact ? 0.245 : 0.29);
  const total = Math.max(projects.length, 1);

  return projects.map((project, index) => {
    const vertical = total === 1 ? 0 : 1 - (2 * (index + 0.5)) / total;
    const planar = Math.sqrt(Math.max(0, 1 - vertical * vertical));
    const angle = index * GOLDEN_ANGLE;
    const shell = base * (0.94 + (index % 4) * 0.045);

    const saved = project.position && ['x', 'y', 'z'].every(axis => Number.isFinite(project.position[axis]))
      ? project.position
      : null;

    return {
      ...project,
      x: saved ? saved.x * base : Math.cos(angle) * planar * shell * 1.08,
      y: saved ? saved.y * base : vertical * shell * 0.76,
      z: saved ? saved.z * base : Math.sin(angle) * planar * shell,
      rotation: Number.isFinite(project.rotation) ? project.rotation : 0,
      tilt: Number.isFinite(project.tilt) ? project.tilt : 0,
      radius: compact ? 7.2 : 9.2,
    };
  });
}

/** Rotate a 3D point and project it onto the 2D canvas with perspective. */
export function project3DPoint(point, yaw, pitch, cameraDistance, focalLength, centerX, centerY) {
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);

  const rotatedX = point.x * cosYaw - point.z * sinYaw;
  const yawZ = point.x * sinYaw + point.z * cosYaw;
  const rotatedY = point.y * cosPitch - yawZ * sinPitch;
  const rotatedZ = point.y * sinPitch + yawZ * cosPitch;
  const depth = Math.max(cameraDistance * 0.28, cameraDistance - rotatedZ);
  const scale = focalLength / depth;

  return {
    x: centerX + rotatedX * scale,
    y: centerY + rotatedY * scale,
    z: rotatedZ,
    scale,
  };
}

/** Move a point parallel to the camera plane while preserving its depth. */
export function movePointInCameraPlane(point, deltaX, deltaY, yaw, pitch, projectionScale) {
  const scale = Math.max(0.0001, projectionScale);
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);

  const rotatedX = point.x * cosYaw - point.z * sinYaw;
  const yawZ = point.x * sinYaw + point.z * cosYaw;
  const rotatedY = point.y * cosPitch - yawZ * sinPitch;
  const rotatedZ = point.y * sinPitch + yawZ * cosPitch;

  const targetX = rotatedX + deltaX / scale;
  const targetY = rotatedY + deltaY / scale;
  const targetWorldY = targetY * cosPitch + rotatedZ * sinPitch;
  const targetYawZ = -targetY * sinPitch + rotatedZ * cosPitch;

  return {
    x: targetX * cosYaw + targetYawZ * sinYaw,
    y: targetWorldY,
    z: -targetX * sinYaw + targetYawZ * cosYaw,
  };
}

/** Move a point along the camera's depth axis; positive values bring it forward. */
export function movePointInCameraDepth(point, delta, yaw, pitch) {
  const cosPitch = Math.cos(pitch);
  return {
    x: point.x + delta * Math.sin(yaw) * cosPitch,
    y: point.y + delta * Math.sin(pitch),
    z: point.z + delta * Math.cos(yaw) * cosPitch,
  };
}

/**
 * A self-contained 3D constellation renderer.
 * It uses a perspective-projected 3D scene on Canvas 2D, so Echo stays fast,
 * dependency-free, and usable offline.
 */
export class UniverseCanvas {
  constructor(canvas, projects, { compact = false, onSelect = null, onTransform = null, reducedMotion = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });
    this.projects = projects;
    this.compact = compact;
    this.onSelect = onSelect;
    this.onTransform = onTransform;
    this.reducedMotion = reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.t = 0;
    this.yaw = SHARED_UNIVERSE_VIEW.yaw;
    this.pitch = SHARED_UNIVERSE_VIEW.pitch;
    this.zoom = SHARED_UNIVERSE_VIEW.zoom;
    this.mode = SHARED_UNIVERSE_VIEW.mode;
    this.nodes = [];
    this.raf = 0;
    this.lastFrame = 0;
    this.lastRender = 0;
    this.drag = null;
    this.pinch = null;
    this.pointers = new Map();
    this.gestureMoved = false;
    this.hovered = null;
    this.stars = Array.from({ length: compact ? 82 : 190 }, (_, index) => ({
      x: ((((Math.sin(index * 127.1 + 2) * 43758.5453) % 1) + 1) % 1 - 0.5) * 2.5,
      y: ((((Math.sin(index * 93.7 + 5) * 23421.631) % 1) + 1) % 1 - 0.5) * 2.1,
      z: ((((Math.sin(index * 71.3 + 9) * 19283.174) % 1) + 1) % 1 - 0.5) * 2.4,
      r: index % 9 === 0 ? 1.35 : 0.62,
      alpha: 0.14 + (index % 5) * 0.065,
    }));

    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);
    this.onPointerCancel = this.onPointerCancel.bind(this);
    this.onLostPointerCapture = this.onLostPointerCapture.bind(this);
    this.onWheel = this.onWheel.bind(this);
    this.onKeyDown = this.onKeyDown.bind(this);
    this.onVisibility = this.onVisibility.bind(this);

    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'application');
    canvas.setAttribute('aria-label', compact
      ? 'Project galaxy. Drag a world to move it, choose Rotate to spin it, or drag empty space to orbit. Select a world to open its details.'
      : 'Project constellation. Choose Move or Rotate, drag a planet to manipulate it, drag empty space to orbit, and scroll or pinch to zoom.');
    // Prevent mobile browsers from taking scene gestures for page scrolling or navigation.
    canvas.style.touchAction = 'none';
    canvas.style.userSelect = 'none';
    canvas.style.webkitUserSelect = 'none';
    canvas.style.webkitTouchCallout = 'none';
    canvas.addEventListener('pointerdown', this.onPointerDown, { passive: false });
    canvas.addEventListener('pointermove', this.onPointerMove, { passive: false });
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerCancel);
    canvas.addEventListener('lostpointercapture', this.onLostPointerCapture);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('keydown', this.onKeyDown);

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.resize();
  }

  onVisibility() {
    if (document.hidden) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    } else if (!this.reducedMotion) {
      this.loop(performance.now());
    }
  }

  setProjects(projects) {
    this.projects = projects;
    this.layout();
    this.render();
  }

  setSelected(id) {
    this.selected = id;
    this.render();
  }

  setMode(mode) {
    if (!['orbit', 'move', 'rotate'].includes(mode)) return false;
    this.mode = mode;
    this.canvas.dataset.mode = mode;
    this.render();
    return true;
  }

  commitTransform(node) {
    if (!node || !this.w || !this.h) return;
    const base = Math.max(1, Math.min(this.w, this.h) * (this.compact ? 0.245 : 0.29));
    const position = {};
    for (const axis of ['x', 'y', 'z']) {
      position[axis] = clamp(node[axis] / base, -2.25, 2.25);
      node[axis] = position[axis] * base;
    }
    node.position = position;
    node.rotation = wrapAngle(Number.isFinite(node.rotation) ? node.rotation : 0);
    node.tilt = clamp(Number.isFinite(node.tilt) ? node.tilt : 0, -1.35, 1.35);
    this.onTransform?.(node.id, {
      position: { ...position },
      rotation: node.rotation,
      tilt: node.tilt,
    });
  }

  moveSelectedDepth(direction) {
    const node = this.nodes.find(item => item.id === this.selected);
    if (!node || !this.w || !this.h || !Number.isFinite(direction) || direction === 0) return false;
    const distance = Math.min(this.w, this.h) * (this.compact ? 0.245 : 0.29) * 0.16 * Math.sign(direction);
    const moved = movePointInCameraDepth(node, distance, this.yaw, this.pitch);
    Object.assign(node, moved);
    this.commitTransform(node);
    this.render();
    return true;
  }

  resize() {
    if (!this.canvas.isConnected || !this.ctx) return;
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.round(rect.width);
    const height = Math.round(rect.height);
    if (!width || !height) return;

    this.w = width;
    this.h = height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.layout();
    this.render();

    if (!this.reducedMotion && !this.raf) this.loop(performance.now());
  }

  layout() {
    if (!this.w || !this.h) return;
    this.nodes = buildSphericalLayout(this.projects, this.w, this.h, this.compact);
  }

  project(point, cameraDistance, focalLength, centerX, centerY) {
    return project3DPoint(point, this.yaw, this.pitch, cameraDistance, focalLength, centerX, centerY);
  }

  drawOrbit(radius, tiltX, tiltY, alpha, dashed, cameraDistance, focalLength, centerX, centerY) {
    const c = this.ctx;
    const cosX = Math.cos(tiltX);
    const sinX = Math.sin(tiltX);
    const cosY = Math.cos(tiltY);
    const sinY = Math.sin(tiltY);

    c.beginPath();
    for (let step = 0; step <= 112; step += 1) {
      const angle = (step / 112) * Math.PI * 2;
      const x = Math.cos(angle) * radius * 1.34;
      const y = Math.sin(angle) * radius * 0.68;
      const z = 0;
      const tiltedY = y * cosX - z * sinX;
      const tiltedZ = y * sinX + z * cosX;
      const tiltedX = x * cosY + tiltedZ * sinY;
      const finalZ = -x * sinY + tiltedZ * cosY;
      const point = this.project({ x: tiltedX, y: tiltedY, z: finalZ }, cameraDistance, focalLength, centerX, centerY);
      if (step === 0) c.moveTo(point.x, point.y);
      else c.lineTo(point.x, point.y);
    }
    c.closePath();
    c.strokeStyle = 'rgba(194,222,225,' + alpha + ')';
    c.lineWidth = 1;
    c.setLineDash(dashed ? [3, 8] : []);
    c.stroke();
    c.setLineDash([]);
  }

  drawStarField(spread, cameraDistance, focalLength, centerX, centerY) {
    const c = this.ctx;
    for (const star of this.stars) {
      const point = this.project(
        { x: star.x * spread, y: star.y * spread, z: star.z * spread },
        cameraDistance,
        focalLength,
        centerX,
        centerY,
      );
      if (point.x < -4 || point.x > this.w + 4 || point.y < -4 || point.y > this.h + 4) continue;
      const twinkle = this.reducedMotion ? 0 : Math.sin(this.t * 0.7 + star.x * 18 + star.z * 13) * 0.07;
      const depthAlpha = clamp(0.8 + point.scale * 0.18, 0.55, 1.2);
      c.fillStyle = 'rgba(231,241,244,' + clamp((star.alpha + twinkle) * depthAlpha, 0.04, 0.42) + ')';
      c.beginPath();
      c.arc(point.x, point.y, Math.max(0.35, star.r * point.scale), 0, Math.PI * 2);
      c.fill();
    }
  }

  drawCore(centerX, centerY, smallest) {
    const c = this.ctx;
    const radius = this.compact ? 5.6 : 8.3;
    const haloRadius = smallest * (this.compact ? 0.17 : 0.2);
    const halo = c.createRadialGradient(centerX, centerY, 0, centerX, centerY, haloRadius);
    halo.addColorStop(0, 'rgba(192,224,198,.23)');
    halo.addColorStop(0.42, 'rgba(192,224,198,.075)');
    halo.addColorStop(1, 'rgba(192,224,198,0)');
    c.fillStyle = halo;
    c.beginPath();
    c.arc(centerX, centerY, haloRadius, 0, Math.PI * 2);
    c.fill();

    c.save();
    c.strokeStyle = 'rgba(214,235,211,.48)';
    c.lineWidth = 1;
    c.beginPath();
    c.ellipse(centerX, centerY, radius * 2.1, radius * 0.82, -0.34, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.ellipse(centerX, centerY, radius * 1.48, radius * 0.62, 0.72, 0, Math.PI * 2);
    c.stroke();

    c.shadowBlur = 24;
    c.shadowColor = '#d0e5b9';
    const orb = c.createRadialGradient(centerX - radius * 0.35, centerY - radius * 0.4, 0.5, centerX, centerY, radius * 1.35);
    orb.addColorStop(0, '#ffffff');
    orb.addColorStop(0.25, '#e4f1d5');
    orb.addColorStop(0.72, '#a8c68f');
    orb.addColorStop(1, '#526c5c');
    c.fillStyle = orb;
    c.beginPath();
    c.arc(centerX, centerY, radius, 0, Math.PI * 2);
    c.fill();
    c.restore();

    c.font = '700 ' + (this.compact ? 8 : 9) + 'px DM Sans, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#e5eddf';
    c.shadowColor = 'rgba(7,14,24,.9)';
    c.shadowBlur = 7;
    c.fillText('YOU', centerX, centerY + (this.compact ? 23 : 29));
    c.shadowBlur = 0;
  }

  drawPlanet(node, point, active, index) {
    const c = this.ctx;
    const color = CATEGORIES[node.category]?.color || '#c6dfb2';
    const radius = node.radius * clamp(point.scale, 0.72, 1.5) + (active ? 3.2 : 0);
    const pulse = this.reducedMotion ? 0 : Math.sin(this.t * 1.25 + index * 0.8) * 0.5;
    const r = Math.max(3.2, radius + pulse);

    c.save();
    c.globalAlpha = clamp(0.76 + point.scale * 0.18, 0.68, 1);
    c.shadowColor = color;
    c.shadowBlur = active ? 30 : 17;
    const sphere = c.createRadialGradient(point.x - r * 0.34, point.y - r * 0.4, Math.max(0.3, r * 0.04), point.x, point.y, r * 1.25);
    sphere.addColorStop(0, '#ffffff');
    sphere.addColorStop(0.18, color);
    sphere.addColorStop(0.7, color);
    sphere.addColorStop(1, '#111b2a');
    c.fillStyle = sphere;
    c.beginPath();
    c.arc(point.x, point.y, r, 0, Math.PI * 2);
    c.fill();
    c.restore();

    // Fine meridian and latitude lines make each world visibly rotate on its own axis.
    c.save();
    c.translate(point.x, point.y);
    c.rotate(Number.isFinite(node.rotation) ? node.rotation : 0);
    c.beginPath();
    c.ellipse(0, 0, r * 0.34, r * 0.9, Number.isFinite(node.tilt) ? node.tilt : 0, 0, Math.PI * 2);
    c.strokeStyle = active ? 'rgba(255,255,255,.58)' : 'rgba(235,244,246,.24)';
    c.lineWidth = active ? 1 : 0.7;
    c.stroke();
    c.beginPath();
    c.ellipse(0, r * 0.16, r * 0.78, r * 0.2, Number.isFinite(node.tilt) ? node.tilt : 0, Math.PI * 1.08, Math.PI * 1.92);
    c.strokeStyle = active ? 'rgba(255,255,255,.48)' : 'rgba(235,244,246,.18)';
    c.stroke();
    c.restore();

    c.beginPath();
    c.arc(point.x, point.y, r + (active ? 8 : 5), 0, Math.PI * 2);
    c.strokeStyle = active ? 'rgba(255,255,255,.84)' : 'rgba(225,239,244,.28)';
    c.lineWidth = active ? 1.35 : 0.8;
    c.stroke();

    if (active) {
      c.beginPath();
      c.arc(point.x, point.y, r + 13, 0, Math.PI * 2);
      c.strokeStyle = 'rgba(208,229,185,.44)';
      c.lineWidth = 1;
      c.stroke();
    }

    if (!this.compact || this.w > 350) {
      const title = node.name.length > 23 ? node.name.slice(0, 21) + '…' : node.name;
      const labelY = point.y < this.h / 2 - 25 ? point.y - r - 14 : point.y + r + 16;
      c.save();
      c.font = (active ? '700 ' : '500 ') + (this.compact ? 9 : 10) + 'px DM Sans, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = active ? '#ffffff' : '#d1dae4';
      c.shadowColor = 'rgba(5,12,22,.95)';
      c.shadowBlur = 7;
      c.fillText(title, point.x, labelY);
      c.restore();
    }
  }

  render() {
    if (!this.w || !this.h || !this.ctx) return;
    SHARED_UNIVERSE_VIEW.yaw = this.yaw;
    SHARED_UNIVERSE_VIEW.pitch = this.pitch;
    SHARED_UNIVERSE_VIEW.zoom = this.zoom;
    SHARED_UNIVERSE_VIEW.mode = this.mode;
    const c = this.ctx;
    const w = this.w;
    const h = this.h;
    const smallest = Math.min(w, h);
    const centerX = w / 2;
    const centerY = h / 2;
    const focalLength = smallest * 1.78;
    const cameraDistance = (smallest * 1.78) / this.zoom;
    const baseRadius = smallest * (this.compact ? 0.245 : 0.29);

    c.clearRect(0, 0, w, h);
    this.drawStarField(smallest * 1.25, cameraDistance, focalLength, centerX, centerY);

    this.drawOrbit(baseRadius * 0.94, 0.22, -0.42, 0.18, false, cameraDistance, focalLength, centerX, centerY);
    this.drawOrbit(baseRadius * 1.28, 1.02, 0.34, 0.13, true, cameraDistance, focalLength, centerX, centerY);
    if (!this.compact) {
      this.drawOrbit(baseRadius * 1.58, -0.72, 0.88, 0.085, false, cameraDistance, focalLength, centerX, centerY);
    }

    const center = this.project({ x: 0, y: 0, z: 0 }, cameraDistance, focalLength, centerX, centerY);
    const projected = this.nodes
      .map((node, index) => ({
        node,
        index,
        point: this.project(node, cameraDistance, focalLength, centerX, centerY),
      }))
      .sort((a, b) => a.point.z - b.point.z);

    for (const item of projected) {
      const alpha = clamp(0.055 + item.point.scale * 0.045, 0.06, 0.13);
      c.beginPath();
      c.moveTo(center.x, center.y);
      c.lineTo(item.point.x, item.point.y);
      c.strokeStyle = 'rgba(179,210,216,' + alpha + ')';
      c.lineWidth = 0.8;
      c.stroke();
    }

    for (const item of projected) {
      this.drawPlanet(item.node, item.point, item.node.id === this.selected || item.node.id === this.hovered, item.index);
    }

    this.drawCore(centerX, centerY, smallest);
    this.lastRender = performance.now();
  }

  loop(now) {
    cancelAnimationFrame(this.raf);
    if (this.reducedMotion || document.hidden || !this.canvas.isConnected) {
      this.raf = 0;
      return;
    }

    const elapsed = this.lastFrame ? Math.min(60, now - this.lastFrame) : 16;
    this.lastFrame = now;
    this.t += elapsed * 0.001;
    if (!this.drag && !this.pinch && this.pointers.size === 0) this.yaw += elapsed * 0.000022;
    if (now - this.lastRender > 30) this.render();
    this.raf = requestAnimationFrame((next) => this.loop(next));
  }

  coords(event) {
    const bounds = this.canvas.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }

  onPointerDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.pointerType !== 'mouse' && event.cancelable) event.preventDefault();
    if (this.pointers.size === 0) this.gestureMoved = false;
    const point = this.coords(event);
    this.pointers.set(event.pointerId, point);
    try {
      if (this.canvas.setPointerCapture && this.canvas.isConnected) this.canvas.setPointerCapture(event.pointerId);
    } catch {
      // Continue handling the gesture if a mobile webview rejects pointer capture.
    }

    if (this.pointers.size >= 2) {
      const points = Array.from(this.pointers.values()).slice(0, 2);
      const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      this.pinch = { distance: Math.max(1, distance), zoom: this.zoom };
      this.drag = null;
      this.gestureMoved = true;
      return;
    }

    const hit = this.hitTest(point);
    const kind = hit && this.mode !== 'orbit' ? this.mode : 'orbit';
    this.drag = { start: point, last: point, moved: false, kind, nodeId: hit?.id || null };
  }

  onPointerMove(event) {
    if (this.pointers.has(event.pointerId) && event.cancelable) event.preventDefault();
    const point = this.coords(event);
    if (this.pointers.has(event.pointerId)) this.pointers.set(event.pointerId, point);

    if (this.pinch && this.pointers.size >= 2) {
      const points = Array.from(this.pointers.values()).slice(0, 2);
      const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      this.zoom = clamp(this.pinch.zoom * (distance / this.pinch.distance), 0.68, 1.85);
      this.gestureMoved = true;
      this.render();
      return;
    }

    if (this.drag) {
      const dx = point.x - this.drag.last.x;
      const dy = point.y - this.drag.last.y;
      if (Math.hypot(point.x - this.drag.start.x, point.y - this.drag.start.y) > 5) {
        this.drag.moved = true;
        this.gestureMoved = true;
      }
      if (this.drag.moved) {
        if (this.drag.kind === 'move' || this.drag.kind === 'rotate') {
          const node = this.nodes.find(item => item.id === this.drag.nodeId);
          if (node) {
            if (this.drag.kind === 'move') {
              const smallest = Math.min(this.w, this.h);
              const screen = this.project(node, (smallest * 1.78) / this.zoom, smallest * 1.78, this.w / 2, this.h / 2);
              if (event.shiftKey) {
                const moved = movePointInCameraDepth(node, (-dy / Math.max(0.0001, screen.scale)) * 0.85, this.yaw, this.pitch);
                Object.assign(node, moved);
              } else {
                const moved = movePointInCameraPlane(node, dx, dy, this.yaw, this.pitch, screen.scale);
                Object.assign(node, moved);
              }
            } else {
              node.rotation = wrapAngle((node.rotation || 0) + dx * 0.018);
              node.tilt = clamp((node.tilt || 0) + dy * 0.012, -1.35, 1.35);
            }
          }
        } else {
          this.yaw += dx * 0.006;
          this.pitch = clamp(this.pitch + dy * 0.005, -1.18, 1.18);
        }
        this.render();
      }
      this.drag.last = point;
      return;
    }

    const hit = this.hitTest(point);
    this.canvas.style.cursor = hit ? 'grab' : 'grab';
    const nextHover = hit?.id || null;
    if (nextHover !== this.hovered) {
      this.hovered = nextHover;
      if (this.reducedMotion) this.render();
    }
  }

  onPointerUp(event) {
    const drag = this.drag;
    const suppressClick = this.gestureMoved || drag?.moved;
    this.pointers.delete(event.pointerId);
    this.drag = null;
    if (this.pointers.size === 0) this.pinch = null;
    if (suppressClick) {
      if (drag?.moved && (drag.kind === 'move' || drag.kind === 'rotate')) {
        const node = this.nodes.find(item => item.id === drag.nodeId);
        if (node) this.commitTransform(node);
      }
      if (this.pointers.size === 0) this.gestureMoved = false;
      return;
    }

    this.gestureMoved = false;
    const point = this.coords(event);
    const found = this.hitTest(point);
    if (found) this.onSelect?.(found.id);
  }

  onLostPointerCapture(event) {
    if (this.pointers.has(event.pointerId)) this.onPointerCancel(event);
  }

  onPointerCancel(event) {
    const drag = this.drag;
    this.pointers.delete(event.pointerId);
    this.drag = null;
    this.pinch = null;
    if (drag?.moved && (drag.kind === 'move' || drag.kind === 'rotate')) {
      const node = this.nodes.find(item => item.id === drag.nodeId);
      if (node) this.commitTransform(node);
    }
    if (this.pointers.size === 0) this.gestureMoved = false;
  }

  onWheel(event) {
    event.preventDefault();
    this.zoom = clamp(this.zoom * Math.exp(-event.deltaY * 0.001), 0.68, 1.85);
    this.render();
  }

  onKeyDown(event) {
    const step = 0.12;
    if (this.selected && this.mode === 'move' && event.key === 'PageUp') {
      this.moveSelectedDepth(1);
      event.preventDefault();
      return;
    }
    if (this.selected && this.mode === 'move' && event.key === 'PageDown') {
      this.moveSelectedDepth(-1);
      event.preventDefault();
      return;
    }
    if (this.selected && this.mode === 'rotate' && (event.key === '[' || event.key === ']')) {
      const node = this.nodes.find(item => item.id === this.selected);
      if (node) {
        node.rotation = wrapAngle((node.rotation || 0) + (event.key === ']' ? 0.16 : -0.16));
        this.commitTransform(node);
        this.render();
      }
      event.preventDefault();
      return;
    }
    if (event.key === 'ArrowLeft') this.yaw -= step;
    else if (event.key === 'ArrowRight') this.yaw += step;
    else if (event.key === 'ArrowUp') this.pitch = clamp(this.pitch - step, -1.18, 1.18);
    else if (event.key === 'ArrowDown') this.pitch = clamp(this.pitch + step, -1.18, 1.18);
    else if (event.key === '+' || event.key === '=') this.zoom = clamp(this.zoom * 1.12, 0.68, 1.85);
    else if (event.key === '-') this.zoom = clamp(this.zoom / 1.12, 0.68, 1.85);
    else if (event.key === 'Home') {
      this.yaw = -0.48;
      this.pitch = 0.24;
      this.zoom = 1;
    } else return;
    event.preventDefault();
    this.render();
  }

  hitTest(point) {
    let closest = null;
    let closestDistance = Infinity;
    for (const node of this.nodes) {
      const screen = this.project(
        node,
        (Math.min(this.w, this.h) * 1.78) / this.zoom,
        Math.min(this.w, this.h) * 1.78,
        this.w / 2,
        this.h / 2,
      );
      const distance = Math.hypot(screen.x - point.x, screen.y - point.y);
      const limit = node.radius * clamp(screen.scale, 0.72, 1.5) + 13;
      if (distance < limit && distance < closestDistance) {
        closest = node;
        closestDistance = distance;
      }
    }
    return closest;
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.observer.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerCancel);
    this.canvas.removeEventListener('lostpointercapture', this.onLostPointerCapture);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('keydown', this.onKeyDown);
  }
}
