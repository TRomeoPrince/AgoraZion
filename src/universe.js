import { CATEGORIES } from './data.js';

/** Self-contained canvas constellation: no network access, no third-party renderer. */
export class UniverseCanvas {
  constructor(canvas, projects, { compact = false, onSelect = null, reducedMotion = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.projects = projects;
    this.compact = compact;
    this.onSelect = onSelect;
    this.reducedMotion = reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.t = 0;
    this.offset = { x: 0, y: 0 };
    this.drag = null;
    this.nodes = [];
    this.raf = 0;
    this.lastFrame = 0;
    this.stars = Array.from({ length: compact ? 80 : 140 }, (_, i) => ({
      x: ((Math.sin(i * 127.1 + 2) * 43758.5453) % 1 + 1) % 1,
      y: ((Math.sin(i * 93.7 + 5) * 23421.631) % 1 + 1) % 1,
      r: (i % 7 === 0 ? 1.35 : .62), alpha: .14 + (i % 5) * .065,
    }));
    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);
    this.onLeave = this.onLeave.bind(this);
    this.onVisibility = this.onVisibility.bind(this);
    if (!compact) {
      canvas.addEventListener('pointerdown', this.onPointerDown);
      canvas.addEventListener('pointermove', this.onPointerMove);
      canvas.addEventListener('pointerup', this.onPointerUp);
      canvas.addEventListener('pointercancel', this.onLeave);
      canvas.addEventListener('pointerleave', this.onLeave);
    }
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.resize();
  }
  onVisibility() { if (document.hidden) cancelAnimationFrame(this.raf); else if (!this.reducedMotion) this.loop(performance.now()); }
  setProjects(projects) { this.projects = projects; this.resize(); }
  setSelected(id) { this.selected = id; if (this.reducedMotion) this.render(); }
  resize() {
    if (!this.canvas.isConnected || !this.ctx) return;
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.round(rect.width), h = Math.round(rect.height);
    if (!w || !h) return;
    this.w = w; this.h = h;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.layout(); this.render();
    if (!this.reducedMotion && !this.raf) this.loop(performance.now());
  }
  layout() {
    const w = this.w, h = this.h, cx = w / 2 + this.offset.x, cy = h / 2 + this.offset.y;
    const smallest = Math.min(w, h);
    const rBase = this.compact ? smallest * .23 : smallest * .27;
    const total = this.projects.length;
    this.nodes = this.projects.map((p, i) => {
      // A stable, equiangular layout. No API-provided numeric data is fabricated.
      const ring = total > 7 && i >= 7 ? 1.47 : 1;
      const angle = (i * 2.39996323) - Math.PI / 2;
      const wobble = (i % 3) * .12;
      const r = rBase * ring * (1 + wobble);
      return { ...p, x: cx + Math.cos(angle) * r * 1.32, y: cy + Math.sin(angle) * r * .96, radius: this.compact ? 8.7 : 10.5 };
    });
  }
  loop(now) {
    cancelAnimationFrame(this.raf);
    if (this.reducedMotion || document.hidden || !this.canvas.isConnected) { this.raf = 0; return; }
    if (now - this.lastFrame > 32) { this.t += (now - this.lastFrame > 300 ? 16 : now - this.lastFrame) * .001; this.lastFrame = now; this.render(); }
    this.raf = requestAnimationFrame(n => this.loop(n));
  }
  render() {
    if (!this.w || !this.h || !this.ctx) return;
    const c = this.ctx, w = this.w, h = this.h;
    c.clearRect(0, 0, w, h);
    for (const s of this.stars) {
      c.fillStyle = `rgba(231,241,244,${s.alpha + (this.reducedMotion ? 0 : Math.sin(this.t * .5 + s.x * 33) * .08)})`;
      c.beginPath(); c.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2); c.fill();
    }
    const cx = w/2 + this.offset.x, cy = h/2 + this.offset.y;
    c.save(); c.translate(cx,cy); c.rotate(-.32);
    c.strokeStyle = 'rgba(202,230,219,.105)'; c.lineWidth = 1;
    const smallest = Math.min(w,h);
    [smallest*.205,smallest*.32,smallest*.48].forEach((r,i)=>{c.beginPath();c.ellipse(0,0,r*1.45,r*.65,0,0,2*Math.PI);c.stroke();});
    c.restore();
    const halo = c.createRadialGradient(cx,cy,0,cx,cy,80);
    halo.addColorStop(0,'rgba(192,224,198,.19)');halo.addColorStop(1,'rgba(192,224,198,0)');
    c.fillStyle = halo;c.beginPath();c.arc(cx,cy,80,0,Math.PI*2);c.fill();
    for (const node of this.nodes) {
      c.beginPath(); c.moveTo(cx,cy); c.lineTo(node.x,node.y);c.strokeStyle='rgba(179,210,216,.105)';c.lineWidth=1;c.stroke();
    }
    c.save(); c.shadowBlur=25;c.shadowColor='#d0e5b9';c.fillStyle='#d0e6bf';c.beginPath();c.arc(cx,cy,8.5,0,Math.PI*2);c.fill();c.restore();
    c.strokeStyle='#e0ecd266';c.lineWidth=1;c.beginPath();c.arc(cx,cy,19+(this.reducedMotion?0:Math.sin(this.t)*1.3),0,Math.PI*2);c.stroke();
    c.font=`600 ${this.compact?9:10}px DM Sans, sans-serif`;c.textAlign='center';c.fillStyle='#d4decf';c.fillText('YOU',cx,cy+37);
    for(const [i,node] of this.nodes.entries()) {
      const col=CATEGORIES[node.category]?.color || '#c6dfb2';
      const active=node.id===this.selected;
      c.save();c.shadowColor=col;c.shadowBlur=active?28:16;
      c.fillStyle=col;c.globalAlpha=active?1:.91;
      const rr=node.radius+(active?4:0)+(this.reducedMotion?0:Math.sin(this.t*1.3+i)*.55);
      c.beginPath();c.arc(node.x,node.y,rr,0,Math.PI*2);c.fill();c.restore();
      c.strokeStyle=active?'#fff':'rgba(255,255,255,.28)';c.lineWidth=1;
      c.beginPath();c.arc(node.x,node.y,node.radius+7+(active?3:0),0,Math.PI*2);c.stroke();
      if(!this.compact || w>350) {
        c.font=`${active?700:500} ${this.compact?10:11}px DM Sans, sans-serif`;
        c.fillStyle=active?'#fff':'#d1dae4';
        c.textAlign='center';
        const title=node.name.length>23?node.name.slice(0,21)+'…':node.name;
        c.fillText(title,node.x,node.y + (node.y < cy-30 ? -25 : 33));
      }
    }
  }
  coords(event) { const b=this.canvas.getBoundingClientRect();return {x:event.clientX-b.left,y:event.clientY-b.top}; }
  onPointerDown(event) { if(event.button!==0)return;const p=this.coords(event);this.drag={ start:p,last:p,moved:false };this.canvas.setPointerCapture?.(event.pointerId); }
  onPointerMove(event) {
    const p=this.coords(event);
    if(this.drag) {const dx=p.x-this.drag.last.x,dy=p.y-this.drag.last.y;
      if(Math.hypot(p.x-this.drag.start.x,p.y-this.drag.start.y)>6)this.drag.moved=true;
      if(this.drag.moved){this.offset.x=Math.max(-this.w*.23,Math.min(this.w*.23,this.offset.x+dx));this.offset.y=Math.max(-this.h*.2,Math.min(this.h*.2,this.offset.y+dy));this.layout();if(this.reducedMotion)this.render();}
      this.drag.last=p;return;
    }
    this.canvas.style.cursor=this.nodes.some(n=>Math.hypot(n.x-p.x,n.y-p.y)<23)?'pointer':'grab';
  }
  onPointerUp(event) { const moved=this.drag?.moved;this.drag=null;if(moved)return;
    const p=this.coords(event), found=this.nodes.find(n=>Math.hypot(n.x-p.x,n.y-p.y)<24);
    if(found)this.onSelect?.(found.id);
  }
  onLeave(){this.drag=null;}
  destroy(){cancelAnimationFrame(this.raf);this.raf=0;this.observer.disconnect();document.removeEventListener('visibilitychange',this.onVisibility);if(!this.compact){this.canvas.removeEventListener('pointerdown',this.onPointerDown);this.canvas.removeEventListener('pointermove',this.onPointerMove);this.canvas.removeEventListener('pointerup',this.onPointerUp);this.canvas.removeEventListener('pointercancel',this.onLeave);this.canvas.removeEventListener('pointerleave',this.onLeave);}}
}
