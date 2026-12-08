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
/* Greedy label placement for the solar-system Overview. Pure so it can be tested.
   specs: [{ id, x, y, r, w, h, priority, force }]  (planet centre, radius, label size)
   Tries below, above, right, left, then further out; skips candidates that leave the
   canvas or overlap other labels, other planets, avoid rects (sun label, hint band) or
   avoid circles (the sun). A label that fits nowhere is hidden, except forced ones
   (hovered or selected), which fall back to the default spot. */
export function placeLabels(specs, { width, height, avoidRects = [], avoidCircles = [] } = {}) {
  const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const hitCircle = (r, c) => {
    const nx = Math.max(r.x, Math.min(c.x, r.x + r.w)), ny = Math.max(r.y, Math.min(c.y, r.y + r.h));
    return (nx - c.x) ** 2 + (ny - c.y) ** 2 < c.r * c.r;
  };
  const placed = [];
  const out = new Map();
  const ordered = [...specs].sort((a, b) => (b.priority || 0) - (a.priority || 0));
  for (const s of ordered) {
    const others = specs.filter(o => o.id !== s.id).map(o => ({ x: o.x, y: o.y, r: o.r + 5 }));
    const candidates = [[0, s.r + 16], [0, -(s.r + 14)], [s.w / 2 + s.r + 8, 0], [-(s.w / 2 + s.r + 8), 0], [0, s.r + 30], [0, -(s.r + 28)]];
    const rectFor = (dx, dy) => {
      const cx = Math.min(Math.max(s.x + dx, s.w / 2 + 4), width - s.w / 2 - 4), cy = s.y + dy;
      return { cx, cy, rect: { x: cx - s.w / 2, y: cy - s.h / 2, w: s.w, h: s.h } };
    };
    let chosen = null;
    for (const [dx, dy] of candidates) {
      const c = rectFor(dx, dy);
      if (c.rect.y < 2 || c.rect.y + c.rect.h > height - 2) continue;
      if (placed.some(p => hit(c.rect, p)) || avoidRects.some(a => hit(c.rect, a))
        || avoidCircles.some(a => hitCircle(c.rect, a)) || others.some(a => hitCircle(c.rect, a))) continue;
      chosen = c; break;
    }
    if (!chosen && s.force) chosen = rectFor(0, s.r + 16);
    if (chosen) { placed.push(chosen.rect); out.set(s.id, { x: chosen.cx, y: chosen.cy }); }
  }
  return out;
}

export class UniverseCanvas {
  constructor(canvas, projects, { compact = false, solarSystem = false, onSelect = null, onTransform = null, reducedMotion = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });
    this.projects = projects;
    this.compact = compact;
    this.solarSystem = solarSystem;
    this.paused = false;
    this.speed = 0.5;
    this.velocity = { yaw: 0, pitch: 0, panX: 0, panY: 0 };
    this.panX = 0;
    this.panY = 0;
    this.cameraTarget = {x:0,y:0,z:0};
    this.zoomFocusId = null;
    this.entryTriggered = false;
    this.nodeDragVelocity = new Map();
    this.onSelect = onSelect;
    this.onTransform = onTransform;
    this.reducedMotion = reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.t = 0;
    this.yaw = SHARED_UNIVERSE_VIEW.yaw;
    this.pitch = SHARED_UNIVERSE_VIEW.pitch;
    this.zoom = SHARED_UNIVERSE_VIEW.zoom;
    this.mode = 'orbit';
    this.nodes = [];
    this.raf = 0;
    this.lastFrame = 0;
    this.lastRender = 0;
    this.drag = null;
    this.pinch = null;
    this.pointers = new Map();
    this.gestureMoved = false;
    this.hovered = null;
    this.stars = Array.from({ length: compact ? 620 : 1800 }, (_, index) => ({
      x: ((((Math.sin(index * 127.1 + 2) * 43758.5453) % 1) + 1) % 1 - 0.5) * 2.5,
      y: ((((Math.sin(index * 93.7 + 5) * 23421.631) % 1) + 1) % 1 - 0.5) * 2.1,
      z: ((((Math.sin(index * 71.3 + 9) * 19283.174) % 1) + 1) % 1 - 0.5) * 2.4,
      r: index % 53 === 0 ? 2.0 : index % 11 === 0 ? 1.18 : 0.38 + (index % 5) * 0.105,
      alpha: index % 53 === 0 ? 0.62 : 0.10 + (index % 9) * 0.043,
      hue: index % 13 === 0 ? 205 : index % 17 === 0 ? 42 : 0,
    }));

    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);
    this.onPointerCancel = this.onPointerCancel.bind(this);
    this.onLostPointerCapture = this.onLostPointerCapture.bind(this);
    this.onWheel = this.onWheel.bind(this);
    this.onKeyDown = this.onKeyDown.bind(this);
    this.onVisibility = this.onVisibility.bind(this);
    this.lastTapAt = 0;
    this.longPressTimer = 0;
    this.speedHoldTimer = 0;
    this.longPressActive = false;

    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'application');
    canvas.setAttribute('aria-label', compact
      ? 'A living 3D galaxy of your projects. Drag a planet to move it, drag empty space to turn the galaxy, pinch to zoom, and tap a planet to open its details.'
      : 'A living 3D project galaxy. Drag planets to move them, drag empty space to turn the galaxy, pinch to zoom, and tap a planet to open its project.');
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

  togglePaused(){this.paused=!this.paused;return this.paused}
  adjustSpeed(delta){this.speed=clamp(this.speed+delta,.1,2.5);return this.speed}
  resetView(){if(this.entryTimer){clearTimeout(this.entryTimer);this.entryTimer=0;}this.yaw=-.48;this.pitch=.24;this.zoom=1;this.panX=0;this.panY=0;this.cameraTarget={x:0,y:0,z:0};this.zoomFocusId=null;this.entryTriggered=false;this.canvas.classList.remove('is-entering');this.speed=.5;this.paused=false;this.t=0;this.velocity={yaw:0,pitch:0,panX:0,panY:0};this.render()}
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
    node.offset=node.offset||{x:0,y:0,z:0};node.offset.x+=moved.x-node.x;node.offset.y+=moved.y-node.y;node.offset.z+=moved.z-node.z;Object.assign(node, moved);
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
    if (this.solarSystem) {
      const base=Math.min(this.w,this.h);
      const mobileScale=this.w<640?.78:1;
      const radii=[base*.16,base*.29,base*.43].map(radius=>radius*mobileScale);
      this.nodes=this.projects.map((project,index)=>({...project,x:0,y:0,z:0,offset:{x:0,y:0,z:0},radius:[11,10,9][project.orbit-1],orbitRadius:radii[project.orbit-1],phase:project.phase??index*GOLDEN_ANGLE}));
    } else this.nodes = buildSphericalLayout(this.projects, this.w, this.h, this.compact);
  }

  project(point, cameraDistance, focalLength, centerX, centerY) {
    return project3DPoint({x:point.x-(this.cameraTarget?.x||0),y:point.y-(this.cameraTarget?.y||0),z:point.z-(this.cameraTarget?.z||0)}, this.yaw, this.pitch, cameraDistance, focalLength, centerX, centerY);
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
      const twinkle = this.reducedMotion ? 0 : Math.sin(this.t * (star.r>1.5?1.35:.7) + star.x * 18 + star.z * 13) * (star.r>1.5?.22:.085);
      const depthAlpha = clamp(0.8 + point.scale * 0.18, 0.55, 1.2);
      const tint = star.hue ? (star.hue === 205 ? '190,216,255' : '255,225,178') : '231,241,244';
      c.fillStyle = 'rgba(' + tint + ',' + clamp((star.alpha + twinkle) * depthAlpha, 0.035, 0.86) + ')';
      c.beginPath();c.arc(point.x,point.y,Math.max(0.35,star.r*point.scale),0,Math.PI*2);c.fill();
      if(star.r>1.5&&!this.reducedMotion){c.save();c.globalAlpha=clamp((star.alpha+twinkle)*.32,.05,.3);c.strokeStyle='rgba(255,245,220,.8)';c.lineWidth=.45;c.beginPath();c.moveTo(point.x-star.r*2,point.y);c.lineTo(point.x+star.r*2,point.y);c.moveTo(point.x,point.y-star.r*2);c.lineTo(point.x,point.y+star.r*2);c.stroke();c.restore();}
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

  drawWorkspaceTooltip(node,point){
    const c=this.ctx,w=214,h=58,x=clamp(point.x-w/2,8,this.w-w-8),y=clamp(point.y-76,8,this.h-h-12);
    c.save();c.fillStyle='rgba(5,10,21,.9)';c.strokeStyle='rgba(226,232,240,.22)';c.lineWidth=1;
    c.beginPath();c.roundRect(x,y,w,h,9);c.fill();c.stroke();
    c.font='700 11px DM Sans,sans-serif';c.textAlign='left';c.textBaseline='top';c.fillStyle='#f8fafc';c.fillText(node.name,x+11,y+9);
    c.font='400 9px DM Sans,sans-serif';c.fillStyle='#aab8ca';c.fillText((node.description||'Workspace').slice(0,39),x+11,y+25);
    c.font='600 9px DM Sans,sans-serif';c.fillStyle='#e8c66f';c.fillText('Click to enter  →',x+11,y+41);c.restore();
  }

  drawSolarSun(x,y,smallest){
    const c=this.ctx,r=Math.max(19,Math.min(30,smallest*.075));
    const corona=c.createRadialGradient(x,y,r*.2,x,y,r*3.8);
    corona.addColorStop(0,'rgba(250,204,21,.34)');corona.addColorStop(.35,'rgba(217,119,6,.16)');corona.addColorStop(1,'rgba(217,119,6,0)');
    c.fillStyle=corona;c.beginPath();c.arc(x,y,r*3.8,0,Math.PI*2);c.fill();
    c.save();c.shadowColor='#facc15';c.shadowBlur=34;
    const sun=c.createRadialGradient(x-r*.35,y-r*.4,1,x,y,r);
    sun.addColorStop(0,'#fffbeb');sun.addColorStop(.34,'#facc15');sun.addColorStop(.74,'#d97706');sun.addColorStop(1,'#92400e');
    c.fillStyle=sun;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();c.restore();
    c.font='800 18px Space Grotesk,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#633a08';c.fillText('AZ',x,y);
    c.font='600 8px DM Sans,sans-serif';c.fillStyle='rgba(255,239,190,.8)';c.fillText('AGORA ZION',x,y+r+14);
    if(this.hovered==='universe'){
      c.font='700 10px DM Sans,sans-serif';c.fillStyle='#f7d982';c.fillText('THE UNIVERSE · ENTER',x,y-r-17);
    }
  }

  drawPlanet(node, point, active, index, labels) {
    const c = this.ctx;
    const color = node.color || CATEGORIES[node.category]?.color || '#c6dfb2';
    const radius = node.radius * clamp(point.scale, 0.58, 1.55) + (active ? 3.2 : 0);
    const pulse = this.reducedMotion ? 0 : Math.sin(this.t * 1.25 + index * 0.8) * 0.5;
    const r = Math.max(3.2, radius + pulse);

    c.save();
    c.globalAlpha = clamp((this.solarSystem ? .66 + point.scale*.34 : .76 + point.scale * 0.18), .38, 1);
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
    c.rotate((Number.isFinite(node.rotation) ? node.rotation : 0) + (this.reducedMotion ? 0 : this.t * 0.18));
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
      const spec = this.prepareLabel(node, point, r, active);
      if (labels) labels.push(spec);
      else this.drawPlanetLabel(spec, point.x, point.y < this.h / 2 - 25 ? point.y - r - 14 : point.y + r + 16);
    }
  }

  prepareLabel(node, point, r, active) {
    const c = this.ctx;
    const shortLabels = {
      engineering: 'Engineering', 'prince-os': 'Founder OS', lumen: 'LUMEN',
      'little-universe': 'Little Universe', lab: 'Idea Lab', timeline: 'Timeline', vault: 'Vault'
    };
    const small = this.solarSystem && this.w < 640;
    const title = small ? (shortLabels[node.id] || node.name) : (node.name.length > 23 ? node.name.slice(0, 21) + '…' : node.name);
    const font = (active ? '700 ' : '500 ') + (small ? 8 : this.compact ? 9 : 10) + 'px DM Sans, sans-serif';
    c.save();
    c.font = font;
    const w = c.measureText(title).width + (small ? 12 : 6);
    c.restore();
    return { id: node.id, x: point.x, y: point.y, r, w, h: small ? 14 : 13, title, font, active, small, priority: (active ? 1000 : 0) + point.scale, force: active };
  }

  drawPlanetLabel(spec, x, y) {
    const c = this.ctx;
    c.save();
    c.font = spec.font;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if (spec.small) {
      c.fillStyle = 'rgba(5, 8, 17, 0.72)';
      c.beginPath();
      c.roundRect(x - spec.w / 2, y - 7, spec.w, 14, 6);
      c.fill();
    }
    c.fillStyle = spec.active ? '#ffffff' : '#d1dae4';
    c.shadowColor = 'rgba(5,12,22,.95)';
    c.shadowBlur = 5;
    c.fillText(spec.title, x, y);
    c.restore();
  }

  render() {
    if (!this.w || !this.h || !this.ctx) return;
    SHARED_UNIVERSE_VIEW.yaw = this.yaw;
    SHARED_UNIVERSE_VIEW.pitch = this.pitch;
    SHARED_UNIVERSE_VIEW.zoom = this.zoom;
    SHARED_UNIVERSE_VIEW.mode = 'orbit';
    const c = this.ctx;
    const w = this.w;
    const h = this.h;
    const smallest = Math.min(w, h);
    const centerX = w / 2;
    const centerY = h / 2;
    const focalLength = smallest * 1.78;
    const cameraDistance = (smallest * 1.78) / this.zoom;
    const baseRadius = smallest * (this.compact ? 0.245 : 0.29);
    const sceneCenterX=centerX+(this.panX||0),sceneCenterY=centerY+(this.panY||0);
    if(this.solarSystem&&!this.paused)this.nodes.forEach(node=>{
      const rate=[.78,.48,.31][node.orbit-1];
      const angle=node.phase+this.t*rate;
      const r=node.orbitRadius;
      const tiltX=[.42,-.68,.9][node.orbit-1],tiltY=[-.15,.2,-.55][node.orbit-1];
      const x=Math.cos(angle)*r*1.34, y=Math.sin(angle)*r*.68;
      const tiltedY=y*Math.cos(tiltX), tiltedZ=y*Math.sin(tiltX);
      node.x=x*Math.cos(tiltY)+tiltedZ*Math.sin(tiltY);
      node.y=tiltedY;
      node.z=-x*Math.sin(tiltY)+tiltedZ*Math.cos(tiltY);
      node.x+=node.offset?.x||0;node.y+=node.offset?.y||0;node.z+=node.offset?.z||0;
    });

    c.clearRect(0, 0, w, h);
    c.fillStyle = '#03050a';c.fillRect(0,0,w,h);
    const nebula = c.createRadialGradient(centerX * 0.72, centerY * 0.62, 0, centerX, centerY, smallest * 1.05);
    nebula.addColorStop(0, 'rgba(49,46,129,.16)');
    nebula.addColorStop(0.34, 'rgba(15,118,110,.075)');
    nebula.addColorStop(0.62, 'rgba(212,175,55,.045)');
    nebula.addColorStop(1, 'rgba(3,5,10,0)');
    c.fillStyle = nebula;c.fillRect(0,0,w,h);
    const cloud=c.createRadialGradient(centerX*1.25,centerY*.28,0,centerX*1.25,centerY*.28,smallest*.62);
    cloud.addColorStop(0,'rgba(49,46,129,.10)');cloud.addColorStop(1,'rgba(3,5,10,0)');c.fillStyle=cloud;c.fillRect(0,0,w,h);
    this.drawStarField(smallest * 1.25, cameraDistance, focalLength, sceneCenterX, sceneCenterY);

    if(this.solarSystem){
      this.drawOrbit(smallest*.16,.42,-.15,.22,false,cameraDistance,focalLength,sceneCenterX,sceneCenterY);
      this.drawOrbit(smallest*.29,-.68,.2,.16,false,cameraDistance,focalLength,sceneCenterX,sceneCenterY);
      this.drawOrbit(smallest*.43,.9,-.55,.12,false,cameraDistance,focalLength,sceneCenterX,sceneCenterY);
    } else this.drawOrbit(baseRadius * 0.94, 0.22, -0.42, 0.18, false, cameraDistance, focalLength, centerX, centerY);
    if(!this.solarSystem)this.drawOrbit(baseRadius * 1.28, 1.02, 0.34, 0.13, true, cameraDistance, focalLength, centerX, centerY);
    if (!this.compact&&!this.solarSystem) this.drawOrbit(baseRadius * 1.58, -0.72, 0.88, 0.085, false, cameraDistance, focalLength, centerX, centerY);

    const center = this.project({ x: 0, y: 0, z: 0 }, cameraDistance, focalLength, sceneCenterX, sceneCenterY);
    const projected = this.nodes
      .map((node, index) => ({
        node,
        index,
        point: this.project(node, cameraDistance, focalLength, sceneCenterX, sceneCenterY),
      }))
      .sort((a, b) => a.point.z - b.point.z);

    for (const item of projected) {
      const alpha = this.solarSystem ? (item.node.id===this.hovered?.20:.075) : clamp(0.055 + item.point.scale * 0.045, 0.06, 0.13);
      c.beginPath();
      c.moveTo(center.x, center.y);
      c.lineTo(item.point.x, item.point.y);
      c.strokeStyle = this.solarSystem ? (item.node.id===this.hovered?'rgba(245,205,105,.5)':'rgba(188,202,220,'+alpha+')') : 'rgba(179,210,216,' + alpha + ')';
      c.lineWidth = 0.8;
      c.stroke();
    }

    const isActive = item => item.node.id === this.selected || item.node.id === this.hovered;
    if (this.solarSystem) {
      // Draw the sun at its true depth: farther planets first, then the sun, then nearer planets.
      // Labels are collected and placed afterwards so none is hidden by the sun or overlaps another.
      const labels = [];
      for (const item of projected.filter(entry => entry.point.z <= center.z)) this.drawPlanet(item.node, item.point, isActive(item), item.index, labels);
      this.drawSolarSun(center.x, center.y, smallest);
      for (const item of projected.filter(entry => entry.point.z > center.z)) this.drawPlanet(item.node, item.point, isActive(item), item.index, labels);
      const sunR = Math.max(19, Math.min(30, smallest * .075));
      const c2 = this.ctx;
      c2.save(); c2.font = '600 8px DM Sans,sans-serif'; const sunLabelW = c2.measureText('AGORA ZION').width + 8; c2.restore();
      const placements = placeLabels(labels, {
        width: w, height: h,
        avoidCircles: [{ x: center.x, y: center.y, r: sunR * 1.25 }],
        avoidRects: [
          { x: center.x - sunLabelW / 2, y: center.y + sunR + 6, w: sunLabelW, h: 16 },
          { x: 0, y: h - 62, w, h: 62 }
        ]
      });
      for (const spec of labels) { const spot = placements.get(spec.id); if (spot) this.drawPlanetLabel(spec, spot.x, spot.y); }
      if (this.hovered && this.hovered !== 'universe') {
        const item = projected.find(entry => entry.node.id === this.hovered);
        if (item) this.drawWorkspaceTooltip(item.node, item.point);
      }
    } else {
      for (const item of projected) this.drawPlanet(item.node, item.point, isActive(item), item.index);
      this.drawCore(sceneCenterX, sceneCenterY, smallest);
    }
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
    if (!this.solarSystem) this.t += elapsed * 0.001;
    if (!this.paused && this.solarSystem) this.t += elapsed * .00035 * this.speed;
    if(this.solarSystem&&!this.drag){for(const node of this.nodes){const o=node.offset;if(!o)continue;const v=this.nodeDragVelocity.get(node.id)||{x:0,y:0,z:0};for(const axis of ['x','y','z']){v[axis]+=(-o[axis]*.018-v[axis]*.16);o[axis]+=v[axis];if(Math.abs(o[axis])<.025&&Math.abs(v[axis])<.025){o[axis]=0;v[axis]=0;}}this.nodeDragVelocity.set(node.id,v);}}
    if(this.zoomFocusId){const target=this.nodes.find(node=>node.id===this.zoomFocusId);if(target){const ease=.14;this.cameraTarget.x+=(target.x-this.cameraTarget.x)*ease;this.cameraTarget.y+=(target.y-this.cameraTarget.y)*ease;this.cameraTarget.z+=(target.z-this.cameraTarget.z)*ease;if(this.zoom>6.2&&!this.entryTriggered){this.entryTriggered=true;this.canvas.classList.add('is-entering');const id=this.zoomFocusId;this.entryTimer=setTimeout(()=>{this.entryTimer=0;if(this.zoomFocusId===id&&this.zoom>6.2)this.onSelect?.(id);else{this.entryTriggered=false;this.canvas.classList.remove('is-entering');}},520);}}}else{const ease=.12;this.cameraTarget.x+=(0-this.cameraTarget.x)*ease;this.cameraTarget.y+=(0-this.cameraTarget.y)*ease;this.cameraTarget.z+=(0-this.cameraTarget.z)*ease;}
    if (this.solarSystem && !this.drag && !this.pinch && this.pointers.size===0) {
      this.yaw += this.velocity.yaw; this.pitch=clamp(this.pitch+this.velocity.pitch,-1.18,1.18);
      this.panX+=this.velocity.panX;this.panY+=this.velocity.panY;
      this.velocity.yaw*=.92;this.velocity.pitch*=.92;this.velocity.panX*=.9;this.velocity.panY*=.9;
      if(Math.abs(this.velocity.yaw)<.00001)this.velocity.yaw=0;
      if(Math.abs(this.velocity.pitch)<.00001)this.velocity.pitch=0;
      if(Math.abs(this.velocity.panX)<.01)this.velocity.panX=0;
      if(Math.abs(this.velocity.panY)<.01)this.velocity.panY=0;
    }
    if (!this.solarSystem && !this.drag && !this.pinch && this.pointers.size === 0) this.yaw += elapsed * 0.000022;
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
      if(this.drag?.nodeId)this.zoomFocusId=this.drag.nodeId;else if(this.hovered&&this.hovered!=='universe')this.zoomFocusId=this.hovered;if(this.zoomFocusId)this.entryTriggered=false;
      this.drag = null;
      this.gestureMoved = true;
      return;
    }

    const hit = this.hitTest(point);
    this.longPressActive = false;
    if (!hit && this.solarSystem) {
      const direction = point.x >= this.w / 2 ? 1 : -1;
      this.longPressTimer = setTimeout(() => {
        this.longPressActive = true;
        this.gestureMoved = true;
        this.adjustSpeed(direction * 0.25);
        this.speedHoldTimer = setInterval(() => this.adjustSpeed(direction * 0.25), 260);
      }, 420);
    }
    this.drag = { start: point, last: point, moved: false, kind: hit ? 'move' : 'orbit', nodeId: hit?.id || null };
  }

  onPointerMove(event) {
    if (this.pointers.has(event.pointerId) && event.cancelable) event.preventDefault();
    const point = this.coords(event);
    if (this.pointers.has(event.pointerId)) this.pointers.set(event.pointerId, point);

    if (this.pinch && this.pointers.size >= 2) {
      const points = Array.from(this.pointers.values()).slice(0, 2);
      const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      this.zoom = clamp(this.pinch.zoom * (distance / this.pinch.distance), 0.22, 9.5);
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
        if (this.longPressTimer) { clearTimeout(this.longPressTimer); this.longPressTimer = 0; }
        if (this.longPressActive) { this.drag.last = point; return; }
        if (this.drag.kind === 'rotate') {
          const node=this.nodes.find(item=>item.id===this.drag.nodeId);if(node){node.rotation=(node.rotation||0)+dx*.018;node.tilt=clamp((node.tilt||0)+dy*.012,-1.35,1.35);}
        } else if (this.drag.kind === 'move') {
          const node = this.nodes.find(item => item.id === this.drag.nodeId);
          if (node) {
            const smallest = Math.min(this.w, this.h);
            const screen = this.project(node, (smallest * 1.78) / this.zoom, smallest * 1.78, this.w / 2, this.h / 2);
            if (event.shiftKey) {
              const moved = movePointInCameraDepth(node, (-dy / Math.max(0.0001, screen.scale)) * 0.85, this.yaw, this.pitch);
              Object.assign(node, moved);
            } else {
              const moved = movePointInCameraPlane(node, dx, dy, this.yaw, this.pitch, screen.scale);
              if(this.solarSystem){node.offset=node.offset||{x:0,y:0,z:0};node.offset.x+=moved.x-node.x;node.offset.y+=moved.y-node.y;node.offset.z+=moved.z-node.z;const velocity=this.nodeDragVelocity.get(node.id)||{x:0,y:0,z:0};velocity.x=dx/Math.max(.0001,screen.scale)*.035;velocity.y=dy/Math.max(.0001,screen.scale)*.035;this.nodeDragVelocity.set(node.id,velocity);for(const neighbor of this.nodes){if(neighbor.id===node.id)continue;const dxn=node.offset.x-(neighbor.offset?.x||0),dyn=node.offset.y-(neighbor.offset?.y||0),dzn=node.offset.z-(neighbor.offset?.z||0);neighbor.offset=neighbor.offset||{x:0,y:0,z:0};const spring=this.nodeDragVelocity.get(neighbor.id)||{x:0,y:0,z:0};spring.x+=dxn*.0008;spring.y+=dyn*.0008;spring.z+=dzn*.0008;this.nodeDragVelocity.set(neighbor.id,spring);}}
              Object.assign(node, moved);
            }
          }
        } else {
              if(event.shiftKey){this.panX+=dx;this.panY+=dy;this.velocity.panX=dx*.18;this.velocity.panY=dy*.18;}
          else {this.yaw += dx * 0.006;this.pitch = clamp(this.pitch + dy * 0.005, -1.18, 1.18);this.velocity.yaw=dx*.0009;this.velocity.pitch=dy*.0007;}
        }
        this.render();
      }
      this.drag.last = point;
      return;
    }

    const hit = this.hitTest(point);
    this.canvas.style.cursor = hit ? 'pointer' : 'grab';
    const nextHover = hit?.id || null;
    if (nextHover !== this.hovered) {
      this.hovered = nextHover;
      if (this.reducedMotion) this.render();
    }
  }

  onPointerUp(event) {
    if (this.longPressTimer) { clearTimeout(this.longPressTimer); this.longPressTimer = 0; }
    if (this.speedHoldTimer) { clearInterval(this.speedHoldTimer); this.speedHoldTimer = 0; }
    const wasLongPress = this.longPressActive;
    this.longPressActive = false;
    const drag = this.drag;
    const suppressClick = this.gestureMoved || drag?.moved || wasLongPress;
    this.pointers.delete(event.pointerId);
    this.drag = null;
    if (this.pointers.size === 0) this.pinch = null;
    if (suppressClick) {
      if (drag?.moved && drag.kind === 'move') {
        const node = this.nodes.find(item => item.id === drag.nodeId);
        if (node && !this.solarSystem) this.commitTransform(node);
      }
      if (this.pointers.size === 0) this.gestureMoved = false;
      return;
    }

    this.gestureMoved = false;
    const point = this.coords(event);
    const found = this.hitTest(point);
    if (!found && this.solarSystem) {
      const now = performance.now();
      if (now - this.lastTapAt < 320) {
        this.lastTapAt = 0;
        this.togglePaused();
        this.render();
      } else this.lastTapAt = now;
    }
    if (found) this.onSelect?.(found.id);
  }

  onLostPointerCapture(event) {
    if (this.pointers.has(event.pointerId)) this.onPointerCancel(event);
  }

  onPointerCancel(event) {
    if (this.longPressTimer) { clearTimeout(this.longPressTimer); this.longPressTimer = 0; }
    if (this.speedHoldTimer) { clearInterval(this.speedHoldTimer); this.speedHoldTimer = 0; }
    this.longPressActive = false;
    const drag = this.drag;
    this.pointers.delete(event.pointerId);
    this.drag = null;
    this.pinch = null;
    if (drag?.moved && (drag.kind === 'move' || drag.kind === 'rotate')) {
      const node = this.nodes.find(item => item.id === drag.nodeId);
      if (node && !this.solarSystem) this.commitTransform(node);
    }
    if (this.pointers.size === 0) this.gestureMoved = false;
  }

  onWheel(event) {
    event.preventDefault();
    const pointerTarget=this.hitTest(this.coords(event));
    const targetId=pointerTarget?.id&&pointerTarget.id!=='universe'?pointerTarget.id:(this.hovered&&this.hovered!=='universe'?this.hovered:null);
    if(event.deltaY<0&&targetId&&this.zoomFocusId!==targetId){this.zoomFocusId=targetId;this.entryTriggered=false;this.canvas.classList.remove('is-entering');if(this.entryTimer){clearTimeout(this.entryTimer);this.entryTimer=0;}}
    this.zoom = clamp(this.zoom * Math.exp(-event.deltaY * 0.001), 0.22, 9.5);
    if(event.deltaY>0&&this.zoom<=6.2){this.zoomFocusId=null;this.entryTriggered=false;this.canvas.classList.remove('is-entering');if(this.entryTimer){clearTimeout(this.entryTimer);this.entryTimer=0;}}
    this.render();
  }

  onKeyDown(event) {
    const step = 0.12;
    if (event.key === 'ArrowLeft') this.yaw -= step;
    else if (event.key === 'ArrowRight') this.yaw += step;
    else if (event.key === 'ArrowUp') this.pitch = clamp(this.pitch - step, -1.18, 1.18);
    else if (event.key === 'ArrowDown') this.pitch = clamp(this.pitch + step, -1.18, 1.18);
    else if (event.key === '+' || event.key === '=') this.zoom = clamp(this.zoom * 1.12, 0.22, 9.5);
    else if (event.key === '-') this.zoom = clamp(this.zoom / 1.12, 0.22, 9.5);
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
    if(this.entryTimer)clearTimeout(this.entryTimer);
    if(this.longPressTimer)clearTimeout(this.longPressTimer);
    if(this.speedHoldTimer)clearInterval(this.speedHoldTimer);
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
