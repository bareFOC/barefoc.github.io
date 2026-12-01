/**
 * BareFOC Interactive HTML5 Canvas 2D Visualizations
 * Pure vanilla JS + Canvas 2D | Zero dependencies | Auto light/dark theme
 *
 * Usage:
 *   <div class="bfoc-viz" data-viz="svpwm"></div>
 *   Supported data-viz values:
 *     svpwm, quadrature, lowside_adc, transforms,
 *     pid_lpf, foc_torque, trajectory_wrap, four_bar,
 *     hall_sectors, stepper_microstep, linear_gear_backlash,
 *     coupled_diff, pwm_6pwm_deadtime, dc_hbridge,
 *     trapezoidal_6step, pole_pairs_angle, lpf_bode,
 *     bldc_3pwm_vs_6pwm, stepper_driver_topology,
 *     dc_1pwm_vs_2pwm, smart_driver_spi_stage,
 *     magnetic_encoder_3d, hall_3d_tmag, hall_3d_2dof_joint, thermal_zones,
 *     bareboot_handoff
 */
(() => {
  'use strict';

  if (window.__barefocVizLoaded) return;
  window.__barefocVizLoaded = true;

  const TAU = Math.PI * 2;
  const SQRT3 = Math.sqrt(3);
  const INV_SQRT3 = 1 / SQRT3;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const deg = (r) => (r * 180) / Math.PI;
  const rad = (d) => (d * Math.PI) / 180;
  const wrapPi = (a) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
  const wrap2Pi = (a) => ((a % TAU) + TAU) % TAU;
  const ctxClear = (ctx, w, h, bg) => { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); };

  /* --------------------------------------------------------------------------
   * Theme & Minimal Flat CSS Injection
   * ----------------------------------------------------------------------- */
  function isDarkMode() {
    const html = document.documentElement;
    const body = document.body;
    const scheme =
      body?.getAttribute('data-md-color-scheme') ||
      html.getAttribute('data-theme') ||
      html.getAttribute('data-color-mode');
    if (scheme) return /dark|slate|night/i.test(scheme);
    if (html.classList.contains('dark') || body?.classList.contains('dark')) return true;
    return false;
  }

  function getPalette() {
    const dark = isDarkMode();
    return dark
      ? {
          dark: true,
          bg: '#0e1014',
          panel: '#151820',
          border: '#272c38',
          grid: '#1f2430',
          axis: '#464f63',
          text: '#e6eaf2',
          muted: '#8c96ab',
          a: '#ff5252',
          b: '#22c55e',
          c: '#3b82f6',
          accent: '#f59e0b',
          cyan: '#06b6d4',
          purple: '#a855f7',
          ok: '#22c55e',
          warn: '#f59e0b',
          err: '#ef4444',
          sectorFill: 'rgba(245, 158, 11, 0.14)',
          lowFill: 'rgba(34, 197, 94, 0.16)',
          highFill: 'rgba(59, 130, 246, 0.12)',
          deadFill: 'rgba(239, 68, 68, 0.24)',
          okFill: 'rgba(34, 197, 94, 0.16)',
          errFill: 'rgba(239, 68, 68, 0.16)',
          blueFill: 'rgba(59, 130, 246, 0.16)',
          hizFill: 'rgba(140, 150, 171, 0.14)',
          amberFill: 'rgba(245, 158, 11, 0.15)',
        }
      : {
          dark: false,
          bg: '#fafafa',
          panel: '#ffffff',
          border: '#dcdde2',
          grid: '#eceef2',
          axis: '#9ca3af',
          text: '#111827',
          muted: '#5c6475',
          a: '#dc2626',
          b: '#16a34a',
          c: '#2563eb',
          accent: '#d97706',
          cyan: '#0891b2',
          purple: '#7c3aed',
          ok: '#16a34a',
          warn: '#d97706',
          err: '#dc2626',
          sectorFill: 'rgba(217, 119, 6, 0.12)',
          lowFill: 'rgba(22, 163, 74, 0.14)',
          highFill: 'rgba(37, 99, 235, 0.09)',
          deadFill: 'rgba(220, 38, 38, 0.20)',
          okFill: 'rgba(22, 163, 74, 0.14)',
          errFill: 'rgba(220, 38, 38, 0.12)',
          blueFill: 'rgba(37, 99, 235, 0.12)',
          hizFill: 'rgba(92, 100, 117, 0.12)',
          amberFill: 'rgba(217, 119, 6, 0.12)',
        };
  }

  function injectStyles() {
    if (document.getElementById('bfoc-viz-styles')) return;
    const style = document.createElement('style');
    style.id = 'bfoc-viz-styles';
    style.textContent = `
      .bfoc-viz {
        --bf-bg: #fafafa;
        --bf-panel: #ffffff;
        --bf-border: #dcdde2;
        --bf-text: #111827;
        --bf-muted: #5c6475;
        --bf-accent: #d97706;
        margin: 1.5rem 0;
        border: 1px solid var(--bf-border);
        border-radius: 6px;
        background: var(--bf-bg);
        color: var(--bf-text);
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 12px;
        overflow: hidden;
      }
      .bfoc-viz.bfoc-dark {
        --bf-bg: #0e1014;
        --bf-panel: #151820;
        --bf-border: #272c38;
        --bf-text: #e6eaf2;
        --bf-muted: #8c96ab;
        --bf-accent: #f59e0b;
      }
      .bfoc-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 9px 12px;
        background: var(--bf-panel);
        border-bottom: 1px solid var(--bf-border);
      }
      .bfoc-title {
        font-weight: 700;
        letter-spacing: 0.02em;
        font-size: 12px;
        text-transform: uppercase;
      }
      .bfoc-sub {
        color: var(--bf-muted);
        font-size: 11px;
      }
      .bfoc-canvas-wrap {
        position: relative;
        width: 100%;
        line-height: 0;
      }
      .bfoc-canvas-wrap canvas {
        display: block;
        width: 100%;
        touch-action: none;
      }
      .bfoc-controls {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px 16px;
        padding: 10px 12px;
        background: var(--bf-panel);
        border-top: 1px solid var(--bf-border);
      }
      .bfoc-ctrl {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        white-space: nowrap;
      }
      .bfoc-ctrl label {
        color: var(--bf-muted);
        font-size: 11px;
      }
      .bfoc-ctrl .bfoc-val {
        min-width: 44px;
        text-align: right;
        font-weight: 600;
        font-size: 11px;
      }
      .bfoc-ctrl input[type="range"] {
        width: 105px;
        accent-color: var(--bf-accent);
        cursor: pointer;
        margin: 0;
      }
      .bfoc-btn {
        appearance: none;
        border: 1px solid var(--bf-border);
        background: var(--bf-bg);
        color: var(--bf-text);
        font-family: inherit;
        font-size: 11px;
        font-weight: 600;
        padding: 4px 10px;
        border-radius: 4px;
        cursor: pointer;
        transition: border-color 0.12s, background 0.12s;
      }
      .bfoc-btn:hover {
        border-color: var(--bf-accent);
      }
      .bfoc-btn.active {
        background: var(--bf-accent);
        border-color: var(--bf-accent);
        color: #0e1014;
      }
      .bfoc-stats {
        display: flex;
        flex-wrap: wrap;
        gap: 8px 14px;
        padding: 7px 12px;
        border-top: 1px solid var(--bf-border);
        font-size: 11px;
        color: var(--bf-muted);
      }
      .bfoc-stats strong {
        color: var(--bf-text);
      }
    `;
    document.head.appendChild(style);
  }

  /* --------------------------------------------------------------------------
   * Shared Canvas & UI Helpers
   * ----------------------------------------------------------------------- */
  function createShell(root, title, subtitle, heightPx) {
    root.innerHTML = '';
    root.classList.toggle('bfoc-dark', isDarkMode());

    const head = document.createElement('div');
    head.className = 'bfoc-head';
    head.innerHTML = `<span class="bfoc-title">${title}</span><span class="bfoc-sub">${subtitle}</span>`;

    const wrap = document.createElement('div');
    wrap.className = 'bfoc-canvas-wrap';
    const canvas = document.createElement('canvas');
    canvas.style.height = `${heightPx}px`;
    wrap.appendChild(canvas);

    const stats = document.createElement('div');
    stats.className = 'bfoc-stats';

    const controls = document.createElement('div');
    controls.className = 'bfoc-controls';

    root.append(head, wrap, stats, controls);

    let width = 720;
    let height = heightPx;
    const ctx = canvas.getContext('2d');

    function resize() {
      const rect = wrap.getBoundingClientRect();
      width = Math.max(300, Math.floor(rect.width || 720));
      height = heightPx;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      root.classList.toggle('bfoc-dark', isDarkMode());
    }

    resize();
    return {
      root,
      canvas,
      ctx,
      controls,
      stats,
      resize,
      getSize: () => ({ w: width, h: height }),
    };
  }

  function addButton(parent, label, onClick, active = false) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bfoc-btn' + (active ? ' active' : '');
    btn.textContent = label;
    btn.addEventListener('click', () => onClick(btn));
    parent.appendChild(btn);
    return btn;
  }

  function addSlider(parent, label, min, max, step, value, fmt, onChange) {
    const box = document.createElement('div');
    box.className = 'bfoc-ctrl';
    const lbl = document.createElement('label');
    lbl.textContent = label;
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    const val = document.createElement('span');
    val.className = 'bfoc-val';
    val.textContent = fmt(value);
    input.addEventListener('input', () => {
      const v = parseFloat(input.value);
      val.textContent = fmt(v);
      onChange(v);
    });
    box.append(lbl, input, val);
    parent.appendChild(box);
    return {
      input,
      set(v) {
        input.value = String(v);
        val.textContent = fmt(v);
      },
      refresh() {
        val.textContent = fmt(parseFloat(input.value));
      },
    };
  }

  function drawArrow(ctx, x1, y1, x2, y2, color, lw = 2, head = 7) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1e-3) return;
    const ang = Math.atan2(dy, dx);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - head * Math.cos(ang - 0.4), y2 - head * Math.sin(ang - 0.4));
    ctx.lineTo(x2 - head * Math.cos(ang + 0.4), y2 - head * Math.sin(ang + 0.4));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawFlowArrows(ctx, pts, phase, color, spacing = 30) {
    let total = 0;
    const segs = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const len = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      segs.push({ a: pts[i], b: pts[i + 1], len, acc: total });
      total += len;
    }
    if (total < 6) return;
    const count = Math.max(2, Math.floor(total / spacing));
    for (let k = 0; k < count; k++) {
      const d = ((((k / count) + phase) % 1) + 1) % 1 * total;
      const seg = segs.find((s) => d >= s.acc && d <= s.acc + s.len) || segs[segs.length - 1];
      const t = seg.len > 0 ? (d - seg.acc) / seg.len : 0;
      const x = seg.a[0] + (seg.b[0] - seg.a[0]) * t;
      const y = seg.a[1] + (seg.b[1] - seg.a[1]) * t;
      const ang = Math.atan2(seg.b[1] - seg.a[1], seg.b[0] - seg.a[0]);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(5, 0);
      ctx.lineTo(-4, -3.5);
      ctx.lineTo(-4, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPanelFrame(ctx, x, y, w, h, title, p) {
    ctx.save();
    ctx.fillStyle = p.panel;
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 1;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    if (title) {
      ctx.fillStyle = p.muted;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(title, x + 8, y + 7);
    }
    ctx.restore();
  }

  function attachLifecycle(shell, onFrame, isAnimated) {
    let visible = true;
    let rafId = 0;
    let lastTs = 0;

    function tick(ts) {
      if (!visible) {
        rafId = 0;
        return;
      }
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
      lastTs = ts;
      onFrame(dt);
      if (isAnimated()) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    }

    function wake() {
      if (!visible) return;
      if (isAnimated()) {
        if (!rafId) {
          lastTs = 0;
          rafId = requestAnimationFrame(tick);
        }
      } else {
        onFrame(0);
      }
    }

    const ro = new ResizeObserver(() => {
      shell.resize();
      onFrame(0);
    });
    ro.observe(shell.root);

    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
        if (visible) wake();
      },
      { threshold: 0.02 }
    );
    io.observe(shell.root);

    const mo = new MutationObserver(() => {
      shell.root.classList.toggle('bfoc-dark', isDarkMode());
      onFrame(0);
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'data-color-mode'] });
    if (document.body) {
      mo.observe(document.body, { attributes: true, attributeFilter: ['data-md-color-scheme', 'class'] });
    }

    wake();
    return { wake };
  }

  /* ==========================================================================
   * 1. SVPWM Hexagon + Live PWM & Saddle Waveform Sandbox (/theory/modulation/)
   * ======================================================================= */
  function mountSvpwm(root) {
    const shell = createShell(
      root,
      'Space Vector PWM (barefoc_core::math::svpwm) - Hexagon, Saddle Duties & 7-Segment Timeline',
      'Drag V_ref inside the hexagon to inspect active vector decomposition and center-aligned dwell times',
      410
    );

    const state = {
      playing: true,
      modIndex: 1.154,
      theta: rad(32),
      dragging: false,
      hexMeta: { cx: 165, cy: 205, hexR: 110, scale: 165 },
    };

    const VECS = [
      { id: 'V1', bits: '100', ang: 0 },
      { id: 'V2', bits: '110', ang: Math.PI / 3 },
      { id: 'V3', bits: '010', ang: (2 * Math.PI) / 3 },
      { id: 'V4', bits: '011', ang: Math.PI },
      { id: 'V5', bits: '001', ang: (4 * Math.PI) / 3 },
      { id: 'V6', bits: '101', ang: (5 * Math.PI) / 3 },
    ];
    const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

    function svpwmDuties(vaNorm, vbNorm) {
      const a = vaNorm;
      const b = -0.5 * vaNorm + (SQRT3 * 0.5) * vbNorm;
      const c = -0.5 * vaNorm - (SQRT3 * 0.5) * vbNorm;
      const vMin = Math.min(a, b, c);
      const vMax = Math.max(a, b, c);
      const vOff = -0.5 * (vMin + vMax);
      const rawA = a + vOff + 0.5;
      const rawB = b + vOff + 0.5;
      const rawC = c + vOff + 0.5;
      const overmod = rawA < -1e-4 || rawA > 1.0001 || rawB < -1e-4 || rawB > 1.0001 || rawC < -1e-4 || rawC > 1.0001;
      return {
        duties: [clamp(rawA, 0, 1), clamp(rawB, 0, 1), clamp(rawC, 0, 1)],
        overmod,
      };
    }

    let lc;
    const playBtn = addButton(
      shell.controls,
      'Pause',
      (btn) => {
        state.playing = !state.playing;
        btn.textContent = state.playing ? 'Pause' : 'Play';
        btn.classList.toggle('active', state.playing);
        lc.wake();
      },
      true
    );

    const sMod = addSlider(
      shell.controls,
      'Mod Index',
      0.1,
      1.2,
      0.004,
      state.modIndex,
      (v) => v.toFixed(3),
      (v) => {
        state.modIndex = v;
        lc.wake();
      }
    );

    const sAng = addSlider(
      shell.controls,
      'Angle theta_e',
      0,
      360,
      1,
      32,
      (v) => `${v.toFixed(0)} deg`,
      (v) => {
        state.theta = wrap2Pi(rad(v));
        lc.wake();
      }
    );

    addButton(shell.controls, '1.000 (Sine)', () => {
      state.modIndex = 1.0;
      sMod.set(1.0);
      lc.wake();
    });
    addButton(shell.controls, '1.154 (SVPWM)', () => {
      state.modIndex = 1.154;
      sMod.set(1.154);
      lc.wake();
    });

    function hitHex(e) {
      const rect = shell.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const { cx, cy, hexR } = state.hexMeta;
      return { x, y, dist: Math.hypot(x - cx, y - cy), hexR };
    }

    function updateFromPointer(e) {
      const { x, y } = hitHex(e);
      const { cx, cy, scale } = state.hexMeta;
      const dx = (x - cx) / scale;
      const dy = -(y - cy) / scale;
      const rVdc = clamp(Math.hypot(dx, dy), 0.05, 0.6);
      state.theta = wrap2Pi(Math.atan2(dy, dx));
      state.modIndex = clamp(rVdc * 2, 0.1, 1.2);
      sMod.set(state.modIndex);
      sAng.set(deg(state.theta));
      lc.wake();
    }

    shell.canvas.addEventListener('pointerdown', (e) => {
      const hit = hitHex(e);
      if (hit.dist <= hit.hexR + 22) {
        state.dragging = true;
        state.playing = false;
        playBtn.textContent = 'Play';
        playBtn.classList.remove('active');
        shell.canvas.style.cursor = 'grabbing';
        shell.canvas.setPointerCapture(e.pointerId);
        updateFromPointer(e);
      }
    });
    shell.canvas.addEventListener('pointermove', (e) => {
      if (state.dragging) {
        updateFromPointer(e);
        return;
      }
      const hit = hitHex(e);
      shell.canvas.style.cursor = hit.dist <= hit.hexR + 22 ? 'grab' : 'default';
    });
    shell.canvas.addEventListener('pointerup', () => {
      if (state.dragging) {
        state.dragging = false;
        shell.canvas.style.cursor = 'default';
      }
    });
    shell.canvas.addEventListener('pointercancel', () => {
      state.dragging = false;
      shell.canvas.style.cursor = 'default';
    });

    function render(dt) {
      if (state.playing && !state.dragging && dt > 0) {
        state.theta = wrap2Pi(state.theta + dt * 0.85);
        sAng.set(deg(state.theta));
      }

      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctxClear(ctx, w, h, p.bg);

      const pad = 10;
      const leftW = Math.max(265, Math.min(355, Math.floor(w * 0.44)));
      const rightX = leftW + pad * 1.5;
      const rightW = w - rightX - pad;

      const vMag = state.modIndex * 0.5;
      const va = vMag * Math.cos(state.theta);
      const vb = vMag * Math.sin(state.theta);
      const sectorIdx = Math.floor(state.theta / (Math.PI / 3)) % 6;
      const nextIdx = (sectorIdx + 1) % 6;
      const thetaLocal = state.theta - sectorIdx * (Math.PI / 3);

      let t1 = SQRT3 * vMag * Math.sin(Math.PI / 3 - thetaLocal);
      let t2 = SQRT3 * vMag * Math.sin(thetaLocal);
      const isHexOvermod = t1 + t2 > 1.0005;
      const isCircOvermod = vMag > INV_SQRT3 + 0.0005;
      if (t1 + t2 > 1) {
        const s = 1 / (t1 + t2);
        t1 *= s;
        t2 *= s;
      }
      const svRes = svpwmDuties(va, vb);
      const [ta, tb, tc] = svRes.duties;

      const lPanelW = leftW - pad * 0.5;
      drawPanelFrame(ctx, pad, pad, lPanelW, h - pad * 2, 'SPACE VECTOR HEXAGON (DRAG V_ref)', p);
      const cx = pad + lPanelW / 2;
      const cy = h * 0.51;
      const hexR = Math.min(lPanelW - 96, h - 110) * 0.47;
      const scale = hexR / (2 / 3);
      state.hexMeta = { cx, cy, hexR, scale };

      const rSine = 0.5 * scale;
      const rSvpwm = INV_SQRT3 * scale;

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rSvpwm, 0, TAU, false);
      ctx.arc(cx, cy, rSine, 0, TAU, true);
      ctx.fillStyle = p.okFill;
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + hexR * Math.cos(VECS[sectorIdx].ang), cy - hexR * Math.sin(VECS[sectorIdx].ang));
      ctx.lineTo(cx + hexR * Math.cos(VECS[nextIdx].ang), cy - hexR * Math.sin(VECS[nextIdx].ang));
      ctx.closePath();
      ctx.fillStyle = p.sectorFill;
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = p.axis;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      VECS.forEach((v, i) => {
        const vx = cx + hexR * Math.cos(v.ang);
        const vy = cy - hexR * Math.sin(v.ang);
        if (i === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      });
      ctx.closePath();
      ctx.stroke();

      VECS.forEach((v, i) => {
        const vx = cx + hexR * Math.cos(v.ang);
        const vy = cy - hexR * Math.sin(v.ang);
        const isActive = i === sectorIdx || i === nextIdx;

        ctx.strokeStyle = isActive ? p.accent + 'aa' : p.grid;
        ctx.lineWidth = isActive ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(vx, vy);
        ctx.stroke();

        const lx = cx + (hexR + 24) * Math.cos(v.ang);
        const ly = cy - (hexR + 18) * Math.sin(v.ang);
        ctx.fillStyle = isActive ? p.accent : p.muted;
        ctx.font = '700 9px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(v.id, lx, ly - 5);
        ctx.font = '600 8px ui-monospace, monospace';
        ctx.fillText(`(${v.bits})`, lx, ly + 5);

        const midAng = v.ang + Math.PI / 6;
        ctx.fillStyle = i === sectorIdx ? p.accent : p.muted;
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.fillText(ROMAN[i], cx + hexR * 0.72 * Math.cos(midAng), cy - hexR * 0.72 * Math.sin(midAng));
      });

      ctx.strokeStyle = p.ok;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, rSvpwm, 0, TAU);
      ctx.stroke();

      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = p.cyan;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(cx, cy, rSine, 0, TAU);
      ctx.stroke();
      ctx.restore();

      const p1x = cx + t1 * hexR * Math.cos(VECS[sectorIdx].ang);
      const p1y = cy - t1 * hexR * Math.sin(VECS[sectorIdx].ang);
      const p2x = cx + t2 * hexR * Math.cos(VECS[nextIdx].ang);
      const p2y = cy - t2 * hexR * Math.sin(VECS[nextIdx].ang);
      const synthX = cx + (p1x - cx) + (p2x - cx);
      const synthY = cy + (p1y - cy) + (p2y - cy);

      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(p1x, p1y);
      ctx.lineTo(synthX, synthY);
      ctx.lineTo(p2x, p2y);
      ctx.stroke();
      ctx.restore();

      drawArrow(ctx, cx, cy, p1x, p1y, p.a, 2.2, 6);
      drawArrow(ctx, cx, cy, p2x, p2y, p.c, 2.2, 6);

      const tipX = cx + va * scale;
      const tipY = cy - vb * scale;
      drawArrow(ctx, cx, cy, tipX, tipY, isHexOvermod ? p.err : p.text, 2.6, 8);
      ctx.beginPath();
      ctx.arc(tipX, tipY, 5, 0, TAU);
      ctx.fillStyle = isHexOvermod ? p.err : p.accent;
      ctx.fill();
      ctx.strokeStyle = p.panel;
      ctx.lineWidth = 1.3;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, TAU);
      ctx.fillStyle = p.panel;
      ctx.fill();
      ctx.strokeStyle = p.text;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = p.muted;
      ctx.font = '600 9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('Center: V0(000) / V7(111)  |  Green Ring: +15.4% Headroom', cx, h - 22);

      const topH = Math.floor((h - pad * 3) * 0.45);
      drawPanelFrame(ctx, rightX, pad, rightW, topH, '3-PHASE SADDLE DUTIES (Ta, Tb, Tc) OVER [0, 360 deg]', p);
      const gx1 = rightX + 38;
      const gy1 = pad + 26;
      const gw1 = rightW - 50;
      const gh1 = topH - 42;

      [0, 0.5, 1].forEach((lvl) => {
        const y = gy1 + gh1 * (1 - lvl);
        ctx.strokeStyle = lvl === 0.5 ? p.axis : p.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(gx1, y);
        ctx.lineTo(gx1 + gw1, y);
        ctx.stroke();
        ctx.fillStyle = p.muted;
        ctx.font = '9px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(lvl.toFixed(1), gx1 - 6, y);
      });

      const phCols = [p.a, p.b, p.c];
      const N = 180;
      for (let ph = 0; ph < 3; ph++) {
        ctx.strokeStyle = phCols[ph];
        ctx.lineWidth = ph === 0 ? 2.1 : 1.5;
        ctx.beginPath();
        for (let i = 0; i <= N; i++) {
          const th = (i / N) * TAU;
          const d = svpwmDuties(vMag * Math.cos(th), vMag * Math.sin(th)).duties[ph];
          const x = gx1 + (i / N) * gw1;
          const y = gy1 + gh1 * (1 - d);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      const curX1 = gx1 + (state.theta / TAU) * gw1;
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(curX1, gy1);
      ctx.lineTo(curX1, gy1 + gh1);
      ctx.stroke();

      ctx.fillStyle = p.muted;
      ctx.font = '9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      [0, 90, 180, 270, 360].forEach((d) => {
        ctx.fillText(`${d}`, gx1 + (d / 360) * gw1, gy1 + gh1 + 10);
      });

      const botY = pad * 2 + topH;
      const botH = h - botY - pad;
      drawPanelFrame(ctx, rightX, botY, rightW, botH, 'CENTER-ALIGNED 7-SEGMENT SWITCHING TIMELINE (T_pwm)', p);

      const bx = rightX + 38;
      const bw = rightW - 84;
      const bandTop = botY + 28;
      const bandH = botH - 60;

      const sorted = [ta, tb, tc].slice().sort((x, y) => x - y);
      const dMin = sorted[0];
      const dMid = sorted[1];
      const dMax = sorted[2];
      const segT0Half = (1 - dMax) * 0.5;
      const segFirst = (dMax - dMid) * 0.5;
      const segSecond = (dMid - dMin) * 0.5;
      const segT7Full = dMin;

      const oddSector = sectorIdx % 2 === 0;
      const lblA = oddSector ? 'T1' : 'T2';
      const lblB = oddSector ? 'T2' : 'T1';

      const segs = [
        { len: segT0Half, lbl: 'T0/2', fill: p.hizFill },
        { len: segFirst, lbl: lblA, fill: p.a + '16' },
        { len: segSecond, lbl: lblB, fill: p.c + '16' },
        { len: segT7Full, lbl: 'T7', fill: p.hizFill },
        { len: segSecond, lbl: lblB, fill: p.c + '16' },
        { len: segFirst, lbl: lblA, fill: p.a + '16' },
        { len: segT0Half, lbl: 'T0/2', fill: p.hizFill },
      ];

      let accX = bx;
      segs.forEach((seg) => {
        const sw = seg.len * bw;
        if (sw > 0.5) {
          ctx.fillStyle = seg.fill;
          ctx.fillRect(accX, bandTop, sw, bandH);
          ctx.strokeStyle = p.grid;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(accX, bandTop);
          ctx.lineTo(accX, bandTop + bandH);
          ctx.stroke();

          if (sw > 18) {
            ctx.fillStyle = p.muted;
            ctx.font = '700 8px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillText(seg.lbl, accX + sw / 2, bandTop + bandH + 5);
          }
        }
        accX += sw;
      });

      const rowStep = bandH / 3;
      const pulseArr = [
        { name: 'A', d: ta, col: p.a },
        { name: 'B', d: tb, col: p.b },
        { name: 'C', d: tc, col: p.c },
      ];
      pulseArr.forEach((ph, i) => {
        const y0 = bandTop + 5 + i * rowStep;
        const phH = Math.max(12, rowStep - 12);
        const yBot = y0 + phH;

        ctx.fillStyle = ph.col;
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(`T${ph.name}`, bx - 8, y0 + phH / 2);

        const pw = ph.d * bw;
        const px = bx + (bw - pw) * 0.5;
        ctx.fillStyle = ph.col + '2b';
        ctx.fillRect(px, y0, pw, phH);

        ctx.strokeStyle = ph.col;
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(bx, yBot);
        ctx.lineTo(px, yBot);
        ctx.lineTo(px, y0);
        ctx.lineTo(px + pw, y0);
        ctx.lineTo(px + pw, yBot);
        ctx.lineTo(bx + bw, yBot);
        ctx.stroke();

        ctx.fillStyle = p.text;
        ctx.font = '600 9px ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`${(ph.d * 100).toFixed(0)}%`, bx + bw + 6, y0 + phH / 2);
      });

      ctx.save();
      ctx.setLineDash([2, 3]);
      ctx.strokeStyle = p.axis;
      ctx.beginPath();
      ctx.moveTo(bx + bw / 2, bandTop);
      ctx.lineTo(bx + bw / 2, bandTop + bandH);
      ctx.stroke();
      ctx.restore();

      const statusText = isHexOvermod
        ? 'OVERMOD (HEX CLAMP)'
        : isCircOvermod
        ? 'OVERMOD (CORNER)'
        : vMag > 0.5005
        ? 'LINEAR SVPWM (+15.4% ZONE)'
        : 'LINEAR';
      const statusCol = isHexOvermod ? p.err : isCircOvermod ? p.warn : p.ok;

      shell.stats.innerHTML =
        `<span>Sector: <strong>${sectorIdx + 1} (${ROMAN[sectorIdx]})</strong></span>` +
        `<span>Active Vectors: <strong>${VECS[sectorIdx].id}(${VECS[sectorIdx].bits}) + ${VECS[nextIdx].id}(${VECS[nextIdx].bits})</strong></span>` +
        `<span>Duty (Ta, Tb, Tc): <strong>(${ta.toFixed(2)}, ${tb.toFixed(2)}, ${tc.toFixed(2)})</strong></span>` +
        `<span>V_max / V_dc: <strong>${(vMag * 100).toFixed(1)}%</strong></span>` +
        `<span>Status: <strong style="color:${statusCol}">${statusText}</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => state.playing);
  }

  function mountSinePwm(root) {
    const shell = createShell(
      root,
      'Sine PWM (Inverse Clarke) - Phase Voltages, Line-to-Line Vab & 0.50 Vbus Ceiling',
      'Push Vq past 0.50 Vbus to see SinePWM clipping where SVPWM still has +15.4% headroom',
      400
    );

    const state = {
      playing: true,
      vbus: 24,
      vqFrac: 0.45,
      theta: rad(35),
      compareSvpwm: true,
    };

    function sinePhases(th, vq, vbus) {
      const mid = 0.5 * vbus;
      const rawA = vq * Math.sin(th) + mid;
      const rawB = vq * Math.sin(th - TAU / 3) + mid;
      const rawC = vq * Math.sin(th + TAU / 3) + mid;
      return {
        raw: [rawA, rawB, rawC],
        clamped: [clamp(rawA, 0, vbus), clamp(rawB, 0, vbus), clamp(rawC, 0, vbus)],
      };
    }

    function svpwmPhaseA(th, vq, vbus) {
      const a = vq * Math.sin(th);
      const b = vq * Math.sin(th - TAU / 3);
      const c = vq * Math.sin(th + TAU / 3);
      const vOff = -0.5 * (Math.min(a, b, c) + Math.max(a, b, c));
      return clamp(a + vOff + 0.5 * vbus, 0, vbus);
    }

    let lc;
    addButton(
      shell.controls,
      'Pause',
      (btn) => {
        state.playing = !state.playing;
        btn.textContent = state.playing ? 'Pause' : 'Play';
        btn.classList.toggle('active', state.playing);
        lc.wake();
      },
      true
    );

    let sVq;
    addSlider(
      shell.controls,
      'Vbus',
      6,
      48,
      1,
      state.vbus,
      (v) => `${v.toFixed(0)} V`,
      (v) => {
        state.vbus = v;
        if (sVq) sVq.refresh();
        lc.wake();
      }
    );

    sVq = addSlider(
      shell.controls,
      'Vq / Amp',
      0.1,
      0.58,
      0.01,
      state.vqFrac,
      (frac) => `${(frac * state.vbus).toFixed(1)}V`,
      (frac) => {
        state.vqFrac = frac;
        lc.wake();
      }
    );

    const sTheta = addSlider(
      shell.controls,
      'Angle theta_e',
      0,
      360,
      1,
      35,
      (v) => `${v.toFixed(0)} deg`,
      (v) => {
        state.theta = wrap2Pi(rad(v));
        lc.wake();
      }
    );

    addButton(
      shell.controls,
      'Compare SVPWM',
      (btn) => {
        state.compareSvpwm = !state.compareSvpwm;
        btn.classList.toggle('active', state.compareSvpwm);
        lc.wake();
      },
      true
    );

    function render(dt) {
      if (state.playing && dt > 0) {
        state.theta = wrap2Pi(state.theta + dt * 0.9);
        sTheta.set(deg(state.theta));
      }

      const vbus = state.vbus;
      const vq = state.vqFrac * vbus;
      const clipping = state.vqFrac > 0.5005;
      const curPh = sinePhases(state.theta, vq, vbus);

      let peakVab = 0;
      for (let i = 0; i < 180; i++) {
        const ph = sinePhases((i / 180) * TAU, vq, vbus).clamped;
        peakVab = Math.max(peakVab, Math.abs(ph[0] - ph[1]));
      }
      const busUtilPct = (peakVab / vbus) * 100;

      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctxClear(ctx, w, h, p.bg);

      const pad = 10;
      const leftW = Math.max(245, Math.min(325, Math.floor(w * 0.40)));
      const rightX = leftW + pad * 1.5;
      const rightW = w - rightX - pad;

      const lPanelW = leftW - pad * 0.5;
      drawPanelFrame(ctx, pad, pad, lPanelW, h - pad * 2, 'PHASOR (Vq, theta_e) vs 0.50 Vbus CEILING', p);
      const cx = pad + lPanelW / 2;
      const cy = h * 0.49;
      const rSvpwm = Math.min(lPanelW - 76, h - 128) * 0.47;
      const scale = rSvpwm / INV_SQRT3;
      const rSine = 0.5 * scale;

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rSvpwm, 0, TAU, false);
      ctx.arc(cx, cy, rSine, 0, TAU, true);
      ctx.fillStyle = clipping ? p.errFill : p.okFill;
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = p.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - rSvpwm - 10, cy);
      ctx.lineTo(cx + rSvpwm + 10, cy);
      ctx.moveTo(cx, cy - rSvpwm - 10);
      ctx.lineTo(cx, cy + rSvpwm + 10);
      ctx.stroke();

      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = p.ok;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, rSvpwm, 0, TAU);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = clipping ? p.err : p.cyan;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, rSine, 0, TAU);
      ctx.stroke();

      ctx.font = '700 9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = p.ok;
      ctx.fillText(`SVPWM 0.577 Vbus (${(INV_SQRT3 * vbus).toFixed(1)}V)`, cx, cy - rSvpwm - 12);
      ctx.fillStyle = clipping ? p.err : p.cyan;
      ctx.fillText(`SinePWM 0.50 Vbus (${(0.5 * vbus).toFixed(1)}V)`, cx, cy + rSvpwm + 16);

      const rVec = state.vqFrac * scale;
      const tipX = cx + rVec * Math.cos(state.theta);
      const tipY = cy - rVec * Math.sin(state.theta);
      drawArrow(ctx, cx, cy, tipX, tipY, clipping ? p.err : p.text, 2.6, 8);
      ctx.beginPath();
      ctx.arc(tipX, tipY, 4.5, 0, TAU);
      ctx.fillStyle = clipping ? p.err : p.accent;
      ctx.fill();

      ctx.font = '700 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = clipping ? p.err : p.ok;
      ctx.fillText(
        clipping ? 'SATURATED: Vq > 0.50 Vbus (CLIPPING)' : 'LINEAR SINEPWM (NO CLIPPING)',
        cx,
        h - 24
      );

      const topH = Math.floor((h - pad * 3) * 0.58);
      drawPanelFrame(
        ctx,
        rightX,
        pad,
        rightW,
        topH,
        `PHASE-TO-GROUND VOLTAGES Va, Vb, Vc${state.compareSvpwm ? ' + DASHED SVPWM SADDLE' : ''}`,
        p
      );
      const gx = rightX + 46;
      const gy1 = pad + 28;
      const gw = rightW - 58;
      const gh1 = topH - 44;
      const mapV1 = (volts) => gy1 + gh1 * (1 - clamp(volts / vbus, -0.15, 1.15));

      if (clipping) {
        ctx.fillStyle = p.errFill;
        ctx.fillRect(gx, gy1, gw, 5);
        ctx.fillRect(gx, gy1 + gh1 - 5, gw, 5);
      }

      [
        { v: 0, lbl: '0 V', col: p.axis },
        { v: 0.5 * vbus, lbl: `${(0.5 * vbus).toFixed(0)}V`, col: p.axis },
        { v: vbus, lbl: `${vbus.toFixed(0)}V`, col: clipping ? p.err : p.axis },
      ].forEach((r) => {
        const y = mapV1(r.v);
        ctx.strokeStyle = r.v === 0.5 * vbus ? p.axis : p.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx + gw, y);
        ctx.stroke();

        ctx.fillStyle = r.col;
        ctx.font = '9px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(r.lbl, gx - 6, y);
      });

      const N = 180;
      const phCols = [p.a, p.b, p.c];

      if (state.compareSvpwm) {
        ctx.save();
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = p.accent;
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        for (let i = 0; i <= N; i++) {
          const th = (i / N) * TAU;
          const x = gx + (i / N) * gw;
          const y = mapV1(svpwmPhaseA(th, vq, vbus));
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }

      if (clipping) {
        ctx.save();
        ctx.setLineDash([2, 3]);
        ctx.strokeStyle = p.a + '66';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let i = 0; i <= N; i++) {
          const th = (i / N) * TAU;
          const rawA = sinePhases(th, vq, vbus).raw[0];
          const x = gx + (i / N) * gw;
          const y = gy1 + gh1 * (1 - rawA / vbus);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }

      for (let ph = 0; ph < 3; ph++) {
        ctx.strokeStyle = phCols[ph];
        ctx.lineWidth = ph === 0 ? 2.2 : 1.6;
        ctx.beginPath();
        for (let i = 0; i <= N; i++) {
          const th = (i / N) * TAU;
          const val = sinePhases(th, vq, vbus).clamped[ph];
          const x = gx + (i / N) * gw;
          const y = mapV1(val);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      const curX = gx + (state.theta / TAU) * gw;
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(curX, gy1);
      ctx.lineTo(curX, gy1 + gh1);
      ctx.stroke();

      const botY = pad * 2 + topH;
      const botH = h - botY - pad;
      drawPanelFrame(ctx, rightX, botY, rightW, botH, 'LINE-TO-LINE VOLTAGE Vab = Va - Vb (MAX 0.866 Vbus LINEAR)', p);
      const gy2 = botY + 26;
      const gh2 = botH - 44;
      const mapV2 = (volts) => gy2 + gh2 * (0.5 - clamp(volts / vbus, -1.05, 1.05) * 0.46);

      [-vbus, 0, vbus].forEach((val) => {
        const y = mapV2(val);
        ctx.strokeStyle = val === 0 ? p.axis : p.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx + gw, y);
        ctx.stroke();
        ctx.fillStyle = p.muted;
        ctx.font = '9px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${val > 0 ? '+' : ''}${val.toFixed(0)}V`, gx - 6, y);
      });

      ctx.strokeStyle = p.purple;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const th = (i / N) * TAU;
        const cPh = sinePhases(th, vq, vbus).clamped;
        const vab = cPh[0] - cPh[1];
        const x = gx + (i / N) * gw;
        const y = mapV2(vab);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(curX, gy2);
      ctx.lineTo(curX, gy2 + gh2);
      ctx.stroke();

      ctx.fillStyle = p.muted;
      ctx.font = '9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      [0, 90, 180, 270, 360].forEach((d) => {
        ctx.fillText(`${d}`, gx + (d / 360) * gw, gy2 + gh2 + 10);
      });

      shell.stats.innerHTML =
        `<span>Vbus: <strong>${vbus.toFixed(0)} V</strong></span>` +
        `<span>Vq: <strong style="color:${clipping ? p.err : p.text}">${vq.toFixed(2)} V</strong></span>` +
        `<span>Va / Vb / Vc: <strong>${curPh.clamped[0].toFixed(1)} / ${curPh.clamped[1].toFixed(1)} / ${curPh.clamped[2].toFixed(1)} V</strong></span>` +
        `<span>Line Peak Vab: <strong style="color:${p.purple}">${peakVab.toFixed(2)} V</strong></span>` +
        `<span>Bus Utilization: <strong style="color:${clipping ? p.warn : p.ok}">${busUtilPct.toFixed(1)}%</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => state.playing);
  }

  /* ==========================================================================
   * 2. Interactive Quadrature A/B + 4x Counter (/sensors/quadrature_encoders/)
   * ======================================================================= */
  function mountQuadrature(root) {
    const shell = createShell(
      root,
      'Quadrature Encoder A/B + 4x Edge Counter',
      'Toggle CW/CCW direction to observe 90° phase lead/lag and 4x decoding',
      310
    );

    const state = {
      playing: true,
      dir: 1, // +1 CW, -1 CCW
      speed: 1.0, // cycles/sec
      phase: 0,
      count: 0,
      lastAB: 0b10,
      history: [], // { a, b, edge: +1|-1|0, count }
    };

    // Pre-fill history for clean initial trace
    for (let i = 0; i < 240; i++) {
      state.history.push({ a: 0, b: 0, edge: 0, count: 0 });
    }

    let lc;
    addButton(
      shell.controls,
      'Pause',
      (btn) => {
        state.playing = !state.playing;
        btn.textContent = state.playing ? 'Pause' : 'Play';
        btn.classList.toggle('active', state.playing);
        lc.wake();
      },
      true
    );

    const dirBtn = addButton(
      shell.controls,
      'Dir: CW (+1)',
      (btn) => {
        state.dir *= -1;
        btn.textContent = state.dir > 0 ? 'Dir: CW (+1)' : 'Dir: CCW (-1)';
        btn.classList.toggle('active', state.dir < 0);
        lc.wake();
      },
      false
    );

    addSlider(
      shell.controls,
      'Speed',
      0.2,
      3.0,
      0.1,
      state.speed,
      (v) => `${v.toFixed(1)} cyc/s`,
      (v) => {
        state.speed = v;
        lc.wake();
      }
    );

    addButton(shell.controls, 'Zero Counter', () => {
      state.count = 0;
      lc.wake();
    });

    // Gray-code 4x lookup: index = (prev << 2) | curr
    const QDEC = [0, -1, 1, 0, 1, 0, 0, -1, -1, 0, 0, 1, 0, 1, -1, 0];

    function samplePhase(ph) {
      const f = ((ph % 1) + 1) % 1;
      const a = f < 0.5 ? 1 : 0;
      const b = f >= 0.25 && f < 0.75 ? 1 : 0;
      return { a, b };
    }

    function render(dt) {
      if (state.playing && dt > 0) {
        // Sub-step to guarantee no missed quadrature edges even at high speed
        const subSteps = 4;
        for (let s = 0; s < subSteps; s++) {
          state.phase += (state.dir * state.speed * dt) / subSteps;
          const { a, b } = samplePhase(state.phase);
          const currAB = (a << 1) | b;
          const delta = QDEC[(state.lastAB << 2) | currAB];
          if (delta !== 0) {
            state.count += delta;
            state.lastAB = currAB;
          }
          if (s === subSteps - 1) {
            state.history.push({ a, b, edge: delta, count: state.count });
            if (state.history.length > 260) state.history.shift();
          }
        }
      }

      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const pad = 10;
      const dialW = Math.max(180, Math.min(220, Math.floor(w * 0.28)));
      const scopeX = dialW + pad * 1.5;
      const scopeW = w - scopeX - pad;

      // Left: Optical Wheel + 4x Counter Readout
      drawPanelFrame(ctx, pad, pad, dialW - pad * 0.5, h - pad * 2, 'OPTICAL DISK & 4X', p);
      const cx = pad + (dialW - pad * 0.5) / 2;
      const cy = h * 0.45;
      const R = Math.min(dialW - 56, h - 135) * 0.48;
      const slots = 8;
      const wheelAng = (state.phase / slots) * TAU;

      // Disk slots
      for (let i = 0; i < slots; i++) {
        const a0 = wheelAng + (i / slots) * TAU;
        const a1 = a0 + (0.5 / slots) * TAU;
        ctx.beginPath();
        ctx.arc(cx, cy, R, a0, a1);
        ctx.arc(cx, cy, R * 0.52, a1, a0, true);
        ctx.closePath();
        ctx.fillStyle = p.axis;
        ctx.fill();
      }
      ctx.strokeStyle = p.border;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.stroke();

      // Optical Sensors A & B (offset by 1/4 slot pitch = 90° electrical)
      const cur = samplePhase(state.phase);
      const sensAngA = -Math.PI / 2;
      const sensAngB = sensAngA + (0.25 / slots) * TAU;
      [
        { ang: sensAngA, on: cur.a, col: p.c, lbl: 'A' },
        { ang: sensAngB, on: cur.b, col: p.accent, lbl: 'B' },
      ].forEach((s) => {
        const sx = cx + (R + 10) * Math.cos(s.ang);
        const sy = cy + (R + 10) * Math.sin(s.ang);
        ctx.beginPath();
        ctx.arc(sx, sy, 5, 0, TAU);
        ctx.fillStyle = s.on ? s.col : p.bg;
        ctx.fill();
        ctx.strokeStyle = s.col;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = s.col;
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(s.lbl, cx + (R + 23) * Math.cos(s.ang), cy + (R + 23) * Math.sin(s.ang) + 3);
      });

      // Counter box
      ctx.fillStyle = p.muted;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('4X COUNTER', cx, h - 56);
      ctx.fillStyle = p.text;
      ctx.font = '700 26px ui-monospace, monospace';
      ctx.fillText(String(state.count), cx, h - 26);

      // Right: Live Scrolling A/B Oscilloscope with Edge Markers
      drawPanelFrame(ctx, scopeX, pad, scopeW, h - pad * 2, 'LIVE CH-A / CH-B WAVEFORMS & 4X EDGES', p);
      const gx = scopeX + 38;
      const gw = scopeW - 52;
      const aTop = pad + 42;
      const sigH = 62;
      const bTop = aTop + sigH + 46;

      // Labels
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillStyle = p.c;
      ctx.fillText('CH A', gx - 8, aTop + sigH / 2 + 4);
      ctx.fillStyle = p.accent;
      ctx.fillText('CH B', gx - 8, bTop + sigH / 2 + 4);

      const H = state.history;
      const stepX = gw / (H.length - 1);

      // Edge markers + +/-1 ticks
      for (let i = 1; i < H.length; i++) {
        if (H[i].edge !== 0) {
          const x = gx + i * stepX;
          ctx.save();
          ctx.setLineDash([2, 3]);
          ctx.strokeStyle = H[i].edge > 0 ? p.ok : p.err;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x, aTop - 10);
          ctx.lineTo(x, bTop + sigH + 14);
          ctx.stroke();
          ctx.restore();

          ctx.fillStyle = H[i].edge > 0 ? p.ok : p.err;
          ctx.font = '700 9px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(H[i].edge > 0 ? '+1' : '-1', x, bTop + sigH + 26);
        }
      }

      // Draw Channel A & B digital traces
      const drawTrace = (key, topY, col) => {
        ctx.strokeStyle = p.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(gx, topY + sigH);
        ctx.lineTo(gx + gw, topY + sigH);
        ctx.stroke();

        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < H.length; i++) {
          const x = gx + i * stepX;
          const y = topY + (H[i][key] ? 0 : sigH);
          if (i === 0) ctx.moveTo(x, y);
          else {
            const prevY = topY + (H[i - 1][key] ? 0 : sigH);
            if (prevY !== y) ctx.lineTo(x, prevY);
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
      };

      drawTrace('a', aTop, p.c);
      drawTrace('b', bTop, p.accent);

      shell.stats.innerHTML =
        `<span>Direction: <strong>${state.dir > 0 ? 'CW (A leads B by 90°)' : 'CCW (B leads A by 90°)'}</strong></span>` +
        `<span>State (A,B): <strong>(${cur.a}, ${cur.b})</strong></span>` +
        `<span>4x Count: <strong>${state.count}</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => state.playing);
  }

  /* ==========================================================================
   * 3. Interactive Low-Side ADC Sampling Window (/current_sensing/lowside/)
   * ======================================================================= */
  function mountLowsideAdc(root) {
    const shell = createShell(
      root,
      'Low-Side Shunt ADC Sampling Window (Center-Aligned PWM)',
      'Increase duty cycle to see how the low-side ON window collapses around the bottom-center ADC trigger',
      330
    );

    const state = {
      duty: 0.72,
      minWindow: 0.14, // dead-time + MOSFET ringing + ADC sample-and-hold (% of Tpwm)
    };

    let lc;
    const dutySlider = addSlider(
      shell.controls,
      'Duty Cycle',
      0.05,
      0.98,
      0.01,
      state.duty,
      (v) => `${(v * 100).toFixed(0)}%`,
      (v) => {
        state.duty = v;
        lc.wake();
      }
    );

    addSlider(
      shell.controls,
      'Min ADC Window',
      0.06,
      0.28,
      0.01,
      state.minWindow,
      (v) => `${(v * 100).toFixed(0)}% Tpwm`,
      (v) => {
        state.minWindow = v;
        lc.wake();
      }
    );

    addButton(shell.controls, 'Safe (50%)', () => {
      state.duty = 0.5;
      dutySlider.set(0.5);
      lc.wake();
    });
    addButton(shell.controls, 'Clipped (92%)', () => {
      state.duty = 0.92;
      dutySlider.set(0.92);
      lc.wake();
    });

    function render() {
      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const pad = 10;
      drawPanelFrame(ctx, pad, pad, w - pad * 2, h - pad * 2, 'PWM CARRIER, LOW-SIDE FET GATE & ADC TRIGGER', p);

      const gx = pad + 58;
      const gw = w - pad * 2 - 76;
      const periods = 2;
      const ccr = 1 - state.duty; // Valley-centered low-side window width = (1 - D)

      // Top zone: Triangular Carrier (CNT: 1 -> 0 -> 1 per period)
      const carY = pad + 32;
      const carH = 115;

      // Grid & Y labels
      ctx.font = '10px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = p.muted;
      ctx.fillText('ARR', gx - 8, carY);
      ctx.fillText('0', gx - 8, carY + carH);

      ctx.strokeStyle = p.grid;
      ctx.lineWidth = 1;
      ctx.strokeRect(gx, carY, gw, carH);

      // Shade Low-Side ON windows centered on valleys (t = 0.5, 1.5)
      const lowWidthFrac = 1 - state.duty;
      const deadFrac = state.minWindow * 0.35; // settling + dead-time on each edge
      const sampleFrac = state.minWindow * 0.3; // actual ADC S&H pulse at center
      const usableFrac = Math.max(0, lowWidthFrac - 2 * deadFrac);
      const valid = lowWidthFrac >= state.minWindow;
      const marginal = !valid && lowWidthFrac >= sampleFrac * 1.2;

      for (let k = 0; k < periods; k++) {
        const tCenter = k + 0.5;
        const x0 = gx + ((tCenter - lowWidthFrac / 2) / periods) * gw;
        const ww = (lowWidthFrac / periods) * gw;
        ctx.fillStyle = valid ? p.lowFill : p.deadFill;
        ctx.fillRect(x0, carY, ww, carH);

        // Settling/ringing margins inside low-side window
        const dw = Math.min(ww / 2, (deadFrac / periods) * gw);
        ctx.fillStyle = p.deadFill;
        ctx.fillRect(x0, carY, dw, carH);
        ctx.fillRect(x0 + ww - dw, carY, dw, carH);
      }

      // Carrier triangle
      ctx.strokeStyle = p.axis;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let k = 0; k < periods; k++) {
        const xStart = gx + (k / periods) * gw;
        const xMid = gx + ((k + 0.5) / periods) * gw;
        const xEnd = gx + ((k + 1) / periods) * gw;
        if (k === 0) ctx.moveTo(xStart, carY);
        ctx.lineTo(xMid, carY + carH);
        ctx.lineTo(xEnd, carY);
      }
      ctx.stroke();

      // CCR threshold line
      const ccrY = carY + carH * (1 - ccr);
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(gx, ccrY);
      ctx.lineTo(gx + gw, ccrY);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = p.accent;
      ctx.textAlign = 'right';
      ctx.fillText('CCR', gx - 8, ccrY);

      // Middle track: Low-Side FET Gate (GL)
      const glY = carY + carH + 26;
      const glH = 44;
      ctx.fillStyle = p.b;
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('LOW FET', gx - 8, glY + glH / 2);

      ctx.strokeStyle = p.b;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(gx, glY + glH);
      for (let k = 0; k < periods; k++) {
        const tL = k + 0.5 - lowWidthFrac / 2;
        const tR = k + 0.5 + lowWidthFrac / 2;
        const xL = gx + (tL / periods) * gw;
        const xR = gx + (tR / periods) * gw;
        ctx.lineTo(xL, glY + glH);
        ctx.lineTo(xL, glY);
        ctx.lineTo(xR, glY);
        ctx.lineTo(xR, glY + glH);
      }
      ctx.lineTo(gx + gw, glY + glH);
      ctx.stroke();

      // Bottom track: ADC Trigger & Sample-Hold Window
      const adcY = glY + glH + 26;
      const adcH = 40;
      ctx.fillStyle = valid ? p.cyan : p.err;
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('ADC TRIG', gx - 8, adcY + adcH / 2);

      ctx.strokeStyle = p.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx, adcY + adcH);
      ctx.lineTo(gx + gw, adcY + adcH);
      ctx.stroke();

      for (let k = 0; k < periods; k++) {
        const xMid = gx + ((k + 0.5) / periods) * gw;
        const sw = (sampleFrac / periods) * gw;
        // Bottom-center vertical trigger line
        ctx.save();
        ctx.setLineDash([2, 3]);
        ctx.strokeStyle = valid ? p.cyan : p.err;
        ctx.beginPath();
        ctx.moveTo(xMid, carY);
        ctx.lineTo(xMid, adcY + adcH);
        ctx.stroke();
        ctx.restore();

        // Sample-and-hold pulse
        ctx.fillStyle = valid ? p.cyan + '44' : p.err + '44';
        ctx.fillRect(xMid - sw / 2, adcY, sw, adcH);
        ctx.strokeStyle = valid ? p.cyan : p.err;
        ctx.lineWidth = 1.8;
        ctx.strokeRect(xMid - sw / 2, adcY, sw, adcH);

        ctx.fillStyle = valid ? p.cyan : p.err;
        ctx.font = '700 9px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('SAMPLE', xMid, adcY + adcH + 12);
      }

      const statusText = valid
        ? 'VALID (Shunt Current Measurable)'
        : marginal
        ? 'RINGING OVERLAP (Degraded SNR)'
        : 'WINDOW COLLAPSED (Reconstruct from Other 2 Phases)';
      const statusCol = valid ? p.ok : marginal ? p.warn : p.err;

      shell.stats.innerHTML =
        `<span>Low-Side ON: <strong>${(lowWidthFrac * 100).toFixed(1)}% Tpwm</strong></span>` +
        `<span>Clean Margin: <strong>${(usableFrac * 100).toFixed(1)}% Tpwm</strong></span>` +
        `<span>Status: <strong style="color:${statusCol}">${statusText}</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => false);
  }

  /* ==========================================================================
   * 4. Clarke & Park Frame Explorer (/theory/transforms/)
   * ======================================================================= */
  function mountTransforms(root) {
    const shell = createShell(
      root,
      'Clarke & Park Coordinate Transform Explorer',
      'Watch 3-phase AC (a,b,c) collapse to stationary (α,β) and steady DC (d,q)',
      350
    );

    const state = {
      playing: true,
      theta: rad(35),
      id: 0.0,
      iq: 0.85,
    };

    let lc;
    addButton(
      shell.controls,
      'Pause',
      (btn) => {
        state.playing = !state.playing;
        btn.textContent = state.playing ? 'Pause' : 'Play';
        btn.classList.toggle('active', state.playing);
        lc.wake();
      },
      true
    );

    const thSlider = addSlider(
      shell.controls,
      'θe',
      0,
      360,
      1,
      35,
      (v) => `${v.toFixed(0)}°`,
      (v) => {
        state.theta = rad(v);
        lc.wake();
      }
    );

    addSlider(
      shell.controls,
      'Iq',
      -1.0,
      1.0,
      0.05,
      state.iq,
      (v) => v.toFixed(2),
      (v) => {
        state.iq = v;
        lc.wake();
      }
    );

    addSlider(
      shell.controls,
      'Id',
      -1.0,
      1.0,
      0.05,
      state.id,
      (v) => v.toFixed(2),
      (v) => {
        state.id = v;
        lc.wake();
      }
    );

    function render(dt) {
      if (state.playing && dt > 0) {
        state.theta = wrap2Pi(state.theta + dt * 1.1);
        thSlider.set(deg(state.theta));
      }

      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      // Inverse Park -> (alpha, beta), Inverse Clarke -> (a, b, c)
      const c = Math.cos(state.theta);
      const s = Math.sin(state.theta);
      const iAlpha = state.id * c - state.iq * s;
      const iBeta = state.id * s + state.iq * c;
      const ia = iAlpha;
      const ib = -0.5 * iAlpha + (SQRT3 * 0.5) * iBeta;
      const ic = -0.5 * iAlpha - (SQRT3 * 0.5) * iBeta;

      const pad = 10;
      const colW = (w - pad * 4) / 3;
      const phH = h - pad * 2;
      const cy = pad + phH * 0.45;
      const R = Math.min(colW * 0.36, phH * 0.30);

      // --- Panel 1: 3-Phase (a, b, c) ---
      const x1 = pad;
      drawPanelFrame(ctx, x1, pad, colW, phH, '1. 3-PHASE (Ia, Ib, Ic)', p);
      const c1x = x1 + colW / 2;
      const axes3 = [
        { ang: 0, val: ia, col: p.a, lbl: 'a' },
        { ang: (2 * Math.PI) / 3, val: ib, col: p.b, lbl: 'b' },
        { ang: (4 * Math.PI) / 3, val: ic, col: p.c, lbl: 'c' },
      ];
      axes3.forEach((ax) => {
        const dx = Math.cos(ax.ang);
        const dy = -Math.sin(ax.ang);
        ctx.strokeStyle = p.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(c1x - dx * R, cy - dy * R);
        ctx.lineTo(c1x + dx * R, cy + dy * R);
        ctx.stroke();
        ctx.fillStyle = ax.col;
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(ax.lbl, c1x + dx * (R + 12), cy + dy * (R + 12) + 3);
        drawArrow(ctx, c1x, cy, c1x + dx * ax.val * R, cy + dy * ax.val * R, ax.col, 2.4, 6);
      });

      // Mini 3-phase sine plot at bottom of Panel 1
      const wBoxY = pad + phH - 72;
      const wBoxH = 56;
      const wBoxX = x1 + 12;
      const wBoxW = colW - 24;
      ctx.strokeStyle = p.grid;
      ctx.beginPath();
      ctx.moveTo(wBoxX, wBoxY + wBoxH / 2);
      ctx.lineTo(wBoxX + wBoxW, wBoxY + wBoxH / 2);
      ctx.stroke();

      const iMag = Math.hypot(state.id, state.iq);
      const phi0 = Math.atan2(state.iq, state.id);
      [
        { off: 0, col: p.a },
        { off: -(2 * Math.PI) / 3, col: p.b },
        { off: (2 * Math.PI) / 3, col: p.c },
      ].forEach((tr) => {
        ctx.strokeStyle = tr.col;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let i = 0; i <= 60; i++) {
          const th = (i / 60) * TAU;
          const v = iMag * Math.cos(th + phi0 + tr.off);
          const px = wBoxX + (i / 60) * wBoxW;
          const py = wBoxY + wBoxH / 2 - clamp(v, -1.2, 1.2) * (wBoxH * 0.4);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      });
      const curX1 = wBoxX + (state.theta / TAU) * wBoxW;
      ctx.strokeStyle = p.accent;
      ctx.beginPath();
      ctx.moveTo(curX1, wBoxY);
      ctx.lineTo(curX1, wBoxY + wBoxH);
      ctx.stroke();

      // --- Panel 2: Stationary Clarke (alpha, beta) + Rotating d-q Overlay ---
      const x2 = x1 + colW + pad;
      drawPanelFrame(ctx, x2, pad, colW, phH, '2. CLARKE (Iα, Iβ)', p);
      const c2x = x2 + colW / 2;

      // Unit circle
      ctx.strokeStyle = p.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(c2x, cy, R, 0, TAU);
      ctx.stroke();

      // Stationary alpha-beta axes
      drawArrow(ctx, c2x - R - 6, cy, c2x + R + 10, cy, p.axis, 1.2, 5);
      drawArrow(ctx, c2x, cy + R + 6, c2x, cy - R - 10, p.axis, 1.2, 5);
      ctx.fillStyle = p.muted;
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.fillText('α', c2x + R + 16, cy + 3);
      ctx.fillText('β', c2x + 8, cy - R - 8);

      // Rotating d-q reference axes (dashed)
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = p.accent;
      ctx.beginPath();
      ctx.moveTo(c2x, cy);
      ctx.lineTo(c2x + c * R * 1.08, cy - s * R * 1.08);
      ctx.stroke();
      ctx.strokeStyle = p.cyan;
      ctx.beginPath();
      ctx.moveTo(c2x, cy);
      ctx.lineTo(c2x - s * R * 1.08, cy - c * R * 1.08);
      ctx.stroke();
      ctx.restore();

      // Projections onto alpha & beta
      const vx2 = c2x + iAlpha * R;
      const vy2 = cy - iBeta * R;
      ctx.save();
      ctx.setLineDash([2, 3]);
      ctx.strokeStyle = p.muted;
      ctx.beginPath();
      ctx.moveTo(vx2, vy2);
      ctx.lineTo(vx2, cy);
      ctx.moveTo(vx2, vy2);
      ctx.lineTo(c2x, vy2);
      ctx.stroke();
      ctx.restore();
      drawArrow(ctx, c2x, cy, vx2, vy2, p.text, 2.4, 7);

      // Readout bars bottom Panel 2
      ctx.fillStyle = p.muted;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`Iα = ${iAlpha.toFixed(2)}   Iβ = ${iBeta.toFixed(2)}`, c2x, pad + phH - 22);
      ctx.fillText('Rotates at ωe (AC)', c2x, pad + phH - 40);

      // --- Panel 3: Rotating Park (d, q) Frame (DC!) ---
      const x3 = x2 + colW + pad;
      drawPanelFrame(ctx, x3, pad, colW, phH, '3. PARK (Id, Iq) - DC', p);
      const c3x = x3 + colW / 2;

      ctx.strokeStyle = p.grid;
      ctx.beginPath();
      ctx.arc(c3x, cy, R, 0, TAU);
      ctx.stroke();

      drawArrow(ctx, c3x - R - 6, cy, c3x + R + 10, cy, p.accent, 1.4, 5);
      drawArrow(ctx, c3x, cy + R + 6, c3x, cy - R - 10, p.cyan, 1.4, 5);
      ctx.fillStyle = p.accent;
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.fillText('d', c3x + R + 15, cy + 3);
      ctx.fillStyle = p.cyan;
      ctx.fillText('q', c3x + 8, cy - R - 8);

      // Locked DC components
      const dx3 = c3x + state.id * R;
      const dy3 = cy - state.iq * R;
      drawArrow(ctx, c3x, cy, dx3, cy, p.accent, 2.2, 6);
      drawArrow(ctx, dx3, cy, dx3, dy3, p.cyan, 2.2, 6);
      drawArrow(ctx, c3x, cy, dx3, dy3, p.text, 2.4, 7);

      ctx.fillStyle = p.ok;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('Stationary (DC for PI Loops)', c3x, pad + phH - 40);
      ctx.fillStyle = p.text;
      ctx.fillText(`Id = ${state.id.toFixed(2)}   Iq = ${state.iq.toFixed(2)}`, c3x, pad + phH - 22);

      shell.stats.innerHTML =
        `<span>Ia: <strong style="color:${p.a}">${ia.toFixed(2)}</strong></span>` +
        `<span>Ib: <strong style="color:${p.b}">${ib.toFixed(2)}</strong></span>` +
        `<span>Ic: <strong style="color:${p.c}">${ic.toFixed(2)}</strong></span>` +
        `<span>Iα, Iβ: <strong>(${iAlpha.toFixed(2)}, ${iBeta.toFixed(2)})</strong></span>` +
        `<span>Id, Iq: <strong>(${state.id.toFixed(2)}, ${state.iq.toFixed(2)})</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => state.playing);
  }

  /* ==========================================================================
   * 5. PID + Low-Pass Filter Step-Response Simulator (/theory/control_loops/)
   * ======================================================================= */
  function mountPidLpf(root) {
    const shell = createShell(
      root,
      'PID + Low-Pass Filter + Output Ramp Step-Response Simulator',
      'Tune gains, derivative/measurement LPF Tf, and slew-rate ramp to observe overshoot & clamping',
      370
    );

    const state = {
      kp: 2.8,
      ki: 3.5,
      kd: 0.14,
      tf: 0.02,
      ramp: 120,
      noise: true,
    };

    let lc;
    const sKp = addSlider(shell.controls, 'Kp', 0, 10, 0.1, state.kp, (v) => v.toFixed(1), (v) => { state.kp = v; lc.wake(); });
    const sKi = addSlider(shell.controls, 'Ki', 0, 20, 0.2, state.ki, (v) => v.toFixed(1), (v) => { state.ki = v; lc.wake(); });
    const sKd = addSlider(shell.controls, 'Kd', 0, 1.0, 0.01, state.kd, (v) => v.toFixed(2), (v) => { state.kd = v; lc.wake(); });
    const sTf = addSlider(shell.controls, 'LPF Tf', 0, 0.15, 0.005, state.tf, (v) => `${(v * 1000).toFixed(0)}ms`, (v) => { state.tf = v; lc.wake(); });
    const sRm = addSlider(shell.controls, 'Ramp', 5, 250, 5, state.ramp, (v) => `${v}/s`, (v) => { state.ramp = v; lc.wake(); });

    const setPreset = (kp, ki, kd, tf, ramp) => {
      state.kp = kp; sKp.set(kp);
      state.ki = ki; sKi.set(ki);
      state.kd = kd; sKd.set(kd);
      state.tf = tf; sTf.set(tf);
      state.ramp = ramp; sRm.set(ramp);
      lc.wake();
    };
    addButton(shell.controls, 'Tuned', () => setPreset(2.8, 3.5, 0.14, 0.02, 120));
    addButton(shell.controls, 'Overshoot', () => setPreset(6.5, 14.0, 0.02, 0.01, 250));
    addButton(shell.controls, 'Slew-Limited', () => setPreset(4.5, 4.0, 0.12, 0.02, 15));

    function simulate() {
      const dt = 0.002;
      const T = 2.0;
      const N = Math.floor(T / dt);
      const uMax = 4.0;
      const J = 0.12;
      const b = 0.32;

      const tArr = new Float32Array(N);
      const rArr = new Float32Array(N);
      const xArr = new Float32Array(N);
      const uArr = new Float32Array(N);

      let x = 0;
      let v = 0;
      let integ = 0;
      let ePrev = 0;
      let dFilt = 0;
      let uPrev = 0;
      let clampedCount = 0;

      for (let i = 0; i < N; i++) {
        const t = i * dt;
        const r = t >= 0.1 ? 1.0 : 0.0;
        // Deterministic tiny encoder ripple to make LPF Tf effect visible
        const meas = x + (state.noise ? 0.006 * Math.sin(2 * Math.PI * 55 * t) : 0);
        const e = r - meas;

        // BareFOC style discrete PID + LPF on derivative + anti-windup clamp + output_ramp
        const P = state.kp * e;
        integ = clamp(integ + state.ki * 0.5 * (e + ePrev) * dt, -uMax, uMax);
        const dRaw = (e - ePrev) / dt;
        const alpha = state.tf > 0 ? state.tf / (state.tf + dt) : 0;
        dFilt = alpha * dFilt + (1 - alpha) * dRaw;
        const D = state.kd * dFilt;

        let uRaw = P + integ + D;
        if (Math.abs(uRaw) >= uMax) {
          uRaw = clamp(uRaw, -uMax, uMax);
          clampedCount++;
        }
        const du = clamp(uRaw - uPrev, -state.ramp * dt, state.ramp * dt);
        const u = uPrev + du;

        // Plant Euler-Cromer step
        const acc = (u - b * v) / J;
        v += acc * dt;
        x += v * dt;

        ePrev = e;
        uPrev = u;
        tArr[i] = t;
        rArr[i] = r;
        xArr[i] = x;
        uArr[i] = u;
      }

      // Compute step metrics after t = 0.1
      let peak = 0;
      let t10 = null;
      let t90 = null;
      let settleIdx = Math.floor(0.1 / dt);
      for (let i = Math.floor(0.1 / dt); i < N; i++) {
        if (xArr[i] > peak) peak = xArr[i];
        if (t10 === null && xArr[i] >= 0.1) t10 = tArr[i];
        if (t90 === null && xArr[i] >= 0.9) t90 = tArr[i];
        if (Math.abs(xArr[i] - 1.0) > 0.02) settleIdx = i;
      }
      return {
        N, T, uMax, tArr, rArr, xArr, uArr,
        overshoot: Math.max(0, (peak - 1.0) * 100),
        riseTime: t10 !== null && t90 !== null ? t90 - t10 : null,
        settleTime: settleIdx < N - 1 ? tArr[settleIdx] - 0.1 : null,
        ssErr: Math.abs(1.0 - xArr[N - 1]),
        saturated: clampedCount > 5,
      };
    }

    function render() {
      const sim = simulate();
      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const pad = 10;
      const topH = Math.floor((h - pad * 3) * 0.62);
      const botY = pad * 2 + topH;
      const botH = h - botY - pad;

      // Top Plot: Setpoint vs Plant Response
      drawPanelFrame(ctx, pad, pad, w - pad * 2, topH, 'STEP RESPONSE: SETPOINT r(t) vs PLANT x(t)', p);
      const gx = pad + 44;
      const gw = w - pad * 2 - 58;
      const gy1 = pad + 26;
      const gh1 = topH - 40;
      const yMin1 = -0.2;
      const yMax1 = 1.6;
      const mapY1 = (v) => gy1 + gh1 * (1 - (v - yMin1) / (yMax1 - yMin1));

      [0, 0.5, 1.0, 1.5].forEach((val) => {
        const y = mapY1(val);
        ctx.strokeStyle = val === 0 || val === 1 ? p.axis : p.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx + gw, y);
        ctx.stroke();
        ctx.fillStyle = p.muted;
        ctx.font = '9px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(val.toFixed(1), gx - 6, y);
      });

      // Setpoint dashed
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = p.muted;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < sim.N; i += 2) {
        const x = gx + (sim.tArr[i] / sim.T) * gw;
        const y = mapY1(sim.rArr[i]);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();

      // Plant response
      ctx.strokeStyle = p.c;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let i = 0; i < sim.N; i += 2) {
        const x = gx + (sim.tArr[i] / sim.T) * gw;
        const y = clamp(mapY1(sim.xArr[i]), gy1, gy1 + gh1);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Bottom Plot: Control Effort u(t)
      drawPanelFrame(ctx, pad, botY, w - pad * 2, botH, 'CONTROL EFFORT u(t) WITH CLAMPING & RAMP LIMIT', p);
      const gy2 = botY + 24;
      const gh2 = botH - 36;
      const mapY2 = (v) => gy2 + gh2 * (0.5 - v / (2.3 * sim.uMax));

      [-sim.uMax, 0, sim.uMax].forEach((val) => {
        const y = mapY2(val);
        ctx.strokeStyle = val === 0 ? p.axis : p.err + '66';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx + gw, y);
        ctx.stroke();
        ctx.fillStyle = val === 0 ? p.muted : p.err;
        ctx.font = '9px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.fillText(val === 0 ? '0' : `${val > 0 ? '+' : ''}${val}`, gx - 6, y);
      });

      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let i = 0; i < sim.N; i += 2) {
        const x = gx + (sim.tArr[i] / sim.T) * gw;
        const y = mapY2(sim.uArr[i]);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      shell.stats.innerHTML =
        `<span>Overshoot: <strong>${sim.overshoot.toFixed(1)}%</strong></span>` +
        `<span>Rise (10–90%): <strong>${sim.riseTime !== null ? (sim.riseTime * 1000).toFixed(0) + ' ms' : '--'}</strong></span>` +
        `<span>Settling (2%): <strong>${sim.settleTime !== null ? (sim.settleTime * 1000).toFixed(0) + ' ms' : '>1.9 s'}</strong></span>` +
        `<span>Clamp: <strong style="color:${sim.saturated ? p.warn : p.ok}">${sim.saturated ? 'ACTIVE' : 'LINEAR'}</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => false);
  }

  /* ==========================================================================
   * 6. Stator Flux & Rotor Alignment (90° Torque Angle) (/theory/foc_principles/)
   * ======================================================================= */
  function mountFocTorque(root) {
    const shell = createShell(
      root,
      'Stator Current Vector vs Rotor Flux (90° Torque Angle)',
      'Drag stator vector around the rotor to see why Iq (90°) maximizes torque while Id (0°) makes only heat/radial pull',
      340
    );

    const state = {
      playing: false,
      delta: rad(90), // angle of stator vector relative to rotor N-pole (d-axis)
      mag: 0.85,
      dragging: false,
      motorMeta: { cx: 150, cy: 170, R: 95 },
    };

    let lc;
    const playBtn = addButton(
      shell.controls,
      'Sweep δ',
      (btn) => {
        state.playing = !state.playing;
        btn.textContent = state.playing ? 'Pause' : 'Sweep δ';
        btn.classList.toggle('active', state.playing);
        lc.wake();
      },
      false
    );

    const angSlider = addSlider(
      shell.controls,
      'Angle δ',
      0,
      360,
      1,
      90,
      (v) => `${v.toFixed(0)}°`,
      (v) => {
        state.delta = rad(v);
        lc.wake();
      }
    );

    addSlider(
      shell.controls,
      '|Is|',
      0.2,
      1.0,
      0.05,
      state.mag,
      (v) => `${(v * 100).toFixed(0)}%`,
      (v) => {
        state.mag = v;
        lc.wake();
      }
    );

    const snap = (d) => {
      state.playing = false;
      playBtn.textContent = 'Sweep δ';
      playBtn.classList.remove('active');
      state.delta = rad(d);
      angSlider.set(d);
      lc.wake();
    };
    addButton(shell.controls, '0° (Pure Id)', () => snap(0));
    addButton(shell.controls, '90° (Max Torque)', () => snap(90));
    addButton(shell.controls, '180° (Weakening)', () => snap(180));

    function updatePointer(e) {
      const rect = shell.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const { cx, cy } = state.motorMeta;
      state.delta = wrap2Pi(Math.atan2(-(y - cy), x - cx));
      angSlider.set(deg(state.delta));
      lc.wake();
    }

    shell.canvas.addEventListener('pointerdown', (e) => {
      const rect = shell.canvas.getBoundingClientRect();
      if (e.clientX - rect.left < state.motorMeta.cx + state.motorMeta.R + 40) {
        state.dragging = true;
        state.playing = false;
        playBtn.textContent = 'Sweep δ';
        playBtn.classList.remove('active');
        shell.canvas.setPointerCapture(e.pointerId);
        updatePointer(e);
      }
    });
    shell.canvas.addEventListener('pointermove', (e) => {
      if (state.dragging) updatePointer(e);
    });
    shell.canvas.addEventListener('pointerup', () => {
      state.dragging = false;
    });

    function render(dt) {
      if (state.playing && !state.dragging && dt > 0) {
        state.delta = wrap2Pi(state.delta + dt * 0.85);
        angSlider.set(deg(state.delta));
      }

      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const pad = 10;
      const leftW = Math.max(250, Math.min(340, Math.floor(w * 0.48)));
      const rightX = leftW + pad * 1.5;
      const rightW = w - rightX - pad;

      // Left: Motor Cross-Section
      drawPanelFrame(ctx, pad, pad, leftW - pad * 0.5, h - pad * 2, 'ROTOR (d-AXIS) vs STATOR CURRENT VECTOR', p);
      const cx = pad + (leftW - pad * 0.5) / 2;
      const cy = h / 2 + 8;
      const R = Math.min(leftW - 76, h - 88) * 0.47;
      state.motorMeta = { cx, cy, R };

      // Stator ring
      ctx.strokeStyle = p.border;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.arc(cx, cy, R + 8, 0, TAU);
      ctx.stroke();

      // Rotor permanent magnet (N right +d, S left -d)
      const rMag = R * 0.42;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rMag, -Math.PI / 2, Math.PI / 2);
      ctx.closePath();
      ctx.fillStyle = p.a + '33';
      ctx.fill();
      ctx.strokeStyle = p.a;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, rMag, Math.PI / 2, (3 * Math.PI) / 2);
      ctx.closePath();
      ctx.fillStyle = p.c + '33';
      ctx.fill();
      ctx.strokeStyle = p.c;
      ctx.stroke();

      ctx.font = '700 13px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = p.a;
      ctx.fillText('N', cx + rMag * 0.45, cy);
      ctx.fillStyle = p.c;
      ctx.fillText('S', cx - rMag * 0.45, cy);
      ctx.restore();

      // d and q axes
      drawArrow(ctx, cx - R, cy, cx + R + 4, cy, p.axis, 1, 5);
      drawArrow(ctx, cx, cy + R, cx, cy - R - 4, p.axis, 1, 5);
      ctx.fillStyle = p.muted;
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.fillText('d (Flux)', cx + R - 18, cy + 14);
      ctx.fillText('q (Torque)', cx + 34, cy - R + 6);

      const id = state.mag * Math.cos(state.delta);
      const iq = state.mag * Math.sin(state.delta);
      const vecR = R * 0.96;
      const vx = cx + id * vecR;
      const vy = cy - iq * vecR;

      // Component decomposition (Id radial, Iq tangential)
      drawArrow(ctx, cx, cy, vx, cy, p.warn, 2.4, 6);
      drawArrow(ctx, vx, cy, vx, vy, p.ok, 2.4, 6);
      drawArrow(ctx, cx, cy, vx, vy, p.text, 2.6, 8);
      ctx.beginPath();
      ctx.arc(vx, vy, 5, 0, TAU);
      ctx.fillStyle = p.accent;
      ctx.fill();

      // Curved torque indicator around rotor
      if (Math.abs(iq) > 0.05) {
        const arcR = rMag + 12;
        const span = Math.abs(iq) * 1.1;
        ctx.save();
        ctx.strokeStyle = p.ok;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        if (iq > 0) {
          ctx.arc(cx, cy, arcR, -span / 2, span / 2, false);
        } else {
          ctx.arc(cx, cy, arcR, span / 2, -span / 2, true);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Right Panel: Torque Curve & Component Bars
      drawPanelFrame(ctx, rightX, pad, rightW, h - pad * 2, 'TORQUE τ ∝ |Is|·sin(δ) vs RADIAL Id ∝ cos(δ)', p);
      const gx = rightX + 36;
      const gy = pad + 34;
      const gw = rightW - 50;
      const gh = h - pad * 2 - 120;

      // Axis 0 line
      ctx.strokeStyle = p.axis;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx, gy + gh / 2);
      ctx.lineTo(gx + gw, gy + gh / 2);
      ctx.stroke();

      // Curves: Torque sin(delta) & Radial cos(delta)
      const plotTrig = (fn, col, dashed) => {
        ctx.save();
        if (dashed) ctx.setLineDash([4, 3]);
        ctx.strokeStyle = col;
        ctx.lineWidth = dashed ? 1.5 : 2.2;
        ctx.beginPath();
        for (let i = 0; i <= 120; i++) {
          const a = (i / 120) * TAU;
          const v = state.mag * fn(a);
          const x = gx + (i / 120) * gw;
          const y = gy + gh / 2 - v * (gh * 0.44);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      };
      plotTrig(Math.cos, p.warn, true);
      plotTrig(Math.sin, p.ok, false);

      // Marker at current delta
      const mx = gx + (state.delta / TAU) * gw;
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(mx, gy);
      ctx.lineTo(mx, gy + gh);
      ctx.stroke();

      // Horizontal component meters at bottom right
      const barY = gy + gh + 24;
      const drawMeter = (y, lbl, val, col) => {
        ctx.fillStyle = p.muted;
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.fillText(lbl, gx, y);
        const bx = gx + 100;
        const bw = Math.max(40, gw - 100);
        ctx.fillStyle = p.grid;
        ctx.fillRect(bx, y - 8, bw, 10);
        const mid = bx + bw / 2;
        ctx.fillStyle = col;
        ctx.fillRect(val >= 0 ? mid : mid + (val * bw) / 2, y - 8, Math.abs(val) * (bw / 2), 10);
        ctx.strokeStyle = p.axis;
        ctx.beginPath();
        ctx.moveTo(mid, y - 10);
        ctx.lineTo(mid, y + 4);
        ctx.stroke();
      };
      drawMeter(barY, 'Torque (Iq)', iq, p.ok);
      drawMeter(barY + 24, 'Radial (Id)', id, p.warn);

      const eff = Math.abs(Math.sin(state.delta)) * 100;
      shell.stats.innerHTML =
        `<span>δ: <strong>${deg(state.delta).toFixed(1)}°</strong></span>` +
        `<span>Torque Iq: <strong style="color:${p.ok}">${iq.toFixed(2)}</strong></span>` +
        `<span>Radial Id: <strong style="color:${p.warn}">${id.toFixed(2)}</strong></span>` +
        `<span>Torque/Amp Efficiency: <strong>${eff.toFixed(1)}%</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => state.playing);
  }

  /* ==========================================================================
   * 7. Trapezoidal Profile + Phase-Wrap Visualizer (/kinematics/trajectories_multiturn/)
   * ======================================================================= */
  function mountTrajectoryWrap(root) {
    const shell = createShell(
      root,
      'Trapezoidal / Triangular Trajectory + MultiTurnAccumulator',
      'Adjust target angle, Vmax, and Amax to compare profiles and watch [-π, +π] wrap tracking',
      380
    );

    const state = {
      playing: true,
      target: 10.5, // rad (~1.67 turns)
      vmax: 6.0,
      amax: 10.0,
      tPlay: 0,
    };

    let lc;
    addButton(
      shell.controls,
      'Pause',
      (btn) => {
        state.playing = !state.playing;
        btn.textContent = state.playing ? 'Pause' : 'Play';
        btn.classList.toggle('active', state.playing);
        lc.wake();
      },
      true
    );

    const sTgt = addSlider(shell.controls, 'Target θ', -18, 18, 0.5, state.target, (v) => `${v.toFixed(1)} rad`, (v) => { state.target = v; state.tPlay = 0; lc.wake(); });
    const sVm = addSlider(shell.controls, 'Vmax', 1, 16, 0.5, state.vmax, (v) => `${v.toFixed(1)} r/s`, (v) => { state.vmax = v; lc.wake(); });
    const sAm = addSlider(shell.controls, 'Amax', 2, 30, 1, state.amax, (v) => `${v.toFixed(0)} r/s²`, (v) => { state.amax = v; lc.wake(); });

    addButton(shell.controls, 'Trapezoidal', () => {
      state.target = 12.0; sTgt.set(12.0);
      state.vmax = 6.0; sVm.set(6.0);
      state.amax = 14.0; sAm.set(14.0);
      state.tPlay = 0;
      lc.wake();
    });
    addButton(shell.controls, 'Triangular', () => {
      state.target = 4.0; sTgt.set(4.0);
      state.vmax = 12.0; sVm.set(12.0);
      state.amax = 8.0; sAm.set(8.0);
      state.tPlay = 0;
      lc.wake();
    });

    function buildProfile() {
      const D = Math.abs(state.target);
      const s = state.target >= 0 ? 1 : -1;
      if (D < 1e-4) {
        return { tri: true, ta: 0, tc: 0, T: 0.5, vPeak: 0, evalAt: () => ({ pos: 0, vel: 0, acc: 0 }) };
      }
      const dTri = (state.vmax * state.vmax) / state.amax;
      let ta, tc, vPeak, tri;
      if (D >= dTri) {
        tri = false;
        ta = state.vmax / state.amax;
        tc = (D - dTri) / state.vmax;
        vPeak = state.vmax;
      } else {
        tri = true;
        ta = Math.sqrt(D / state.amax);
        tc = 0;
        vPeak = state.amax * ta;
      }
      const T = 2 * ta + tc;

      function evalAt(t) {
        t = clamp(t, 0, T);
        if (t <= ta) {
          return { pos: 0.5 * s * state.amax * t * t, vel: s * state.amax * t, acc: s * state.amax };
        }
        if (t <= ta + tc) {
          return {
            pos: s * (0.5 * state.amax * ta * ta + vPeak * (t - ta)),
            vel: s * vPeak,
            acc: 0,
          };
        }
        const rem = T - t;
        return {
          pos: state.target - 0.5 * s * state.amax * rem * rem,
          vel: s * state.amax * rem,
          acc: -s * state.amax,
        };
      }
      return { tri, ta, tc, T, vPeak, evalAt };
    }

    function render(dt) {
      const prof = buildProfile();
      const totalLoop = prof.T + 0.6;
      if (state.playing && dt > 0) {
        state.tPlay = (state.tPlay + dt) % totalLoop;
      }
      const curT = clamp(state.tPlay, 0, prof.T);
      const cur = prof.evalAt(curT);
      const rawWrapped = wrapPi(cur.pos);
      const turns = Math.round((cur.pos - rawWrapped) / TAU);

      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const pad = 10;
      const rightW = Math.max(195, Math.min(245, Math.floor(w * 0.34)));
      const leftW = w - rightW - pad * 2.5;
      const plotH = Math.floor((h - pad * 4) / 3);

      const plots = [
        { title: `POSITION θ(t) — ${prof.tri ? 'TRIANGULAR' : 'TRAPEZOIDAL'}`, key: 'pos', col: p.c, lim: Math.max(Math.PI, Math.abs(state.target) * 1.15) },
        { title: 'VELOCITY v(t)', key: 'vel', col: p.ok, lim: Math.max(state.vmax * 1.15, 2) },
        { title: 'ACCELERATION a(t)', key: 'acc', col: p.accent, lim: Math.max(state.amax * 1.25, 4) },
      ];

      plots.forEach((pl, idx) => {
        const y0 = pad + idx * (plotH + pad);
        drawPanelFrame(ctx, pad, y0, leftW, plotH, pl.title, p);
        const gx = pad + 40;
        const gy = y0 + 22;
        const gw = leftW - 52;
        const gh = plotH - 30;
        const mapY = (v) => gy + gh * (0.5 - v / (2 * pl.lim));

        // Zero axis
        ctx.strokeStyle = p.axis;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(gx, mapY(0));
        ctx.lineTo(gx + gw, mapY(0));
        ctx.stroke();

        // Vmax reference on velocity plot
        if (pl.key === 'vel') {
          ctx.save();
          ctx.setLineDash([4, 3]);
          ctx.strokeStyle = p.muted;
          [state.vmax, -state.vmax].forEach((vl) => {
            const yv = mapY(vl);
            ctx.beginPath();
            ctx.moveTo(gx, yv);
            ctx.lineTo(gx + gw, yv);
            ctx.stroke();
          });
          ctx.restore();
        }

        // Wrapped sawtooth overlay on Position plot
        if (pl.key === 'pos') {
          ctx.strokeStyle = p.purple;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          let prevRaw = null;
          for (let i = 0; i <= 180; i++) {
            const t = (i / 180) * prof.T;
            const raw = wrapPi(prof.evalAt(t).pos);
            const x = gx + (i / 180) * gw;
            const y = mapY(raw);
            if (prevRaw === null || Math.abs(raw - prevRaw) > Math.PI) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
            prevRaw = raw;
          }
          ctx.stroke();
        }

        // Main trace
        ctx.strokeStyle = pl.col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= 180; i++) {
          const t = (i / 180) * prof.T;
          const v = prof.evalAt(t)[pl.key];
          const x = gx + (i / 180) * gw;
          const y = mapY(v);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Playhead cursor
        const cx = gx + (prof.T > 0 ? (curT / prof.T) * gw : 0);
        ctx.strokeStyle = p.text;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx, gy);
        ctx.lineTo(cx, gy + gh);
        ctx.stroke();
      });

      // Right Panel: MultiTurnAccumulator [-pi, +pi] Dial
      const rx = pad * 2 + leftW;
      drawPanelFrame(ctx, rx, pad, rightW, h - pad * 2, 'MULTITURN WRAP [-π, +π]', p);
      const dcx = rx + rightW / 2;
      const dcy = pad + 125;
      const dR = Math.min(rightW * 0.34, 72);

      ctx.strokeStyle = p.border;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(dcx, dcy, dR, 0, TAU);
      ctx.stroke();

      // Seam at +-pi (left horizontal)
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = p.err;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(dcx - dR - 14, dcy);
      ctx.lineTo(dcx - dR * 0.25, dcy);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = p.err;
      ctx.font = '700 9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('±π WRAP', dcx - dR - 6, dcy - 12);

      // 0 rad tick
      ctx.fillStyle = p.muted;
      ctx.fillText('0', dcx + dR + 12, dcy + 3);

      // Needle at rawWrapped
      drawArrow(
        ctx,
        dcx,
        dcy,
        dcx + dR * 0.92 * Math.cos(rawWrapped),
        dcy - dR * 0.92 * Math.sin(rawWrapped),
        p.purple,
        2.5,
        7
      );

      // Digital accumulator readouts
      const infoY = dcy + dR + 36;
      ctx.textAlign = 'center';
      ctx.fillStyle = p.muted;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.fillText('FULL TURNS (k)', dcx, infoY);
      ctx.fillStyle = p.accent;
      ctx.font = '700 24px ui-monospace, monospace';
      ctx.fillText(String(turns), dcx, infoY + 26);

      ctx.fillStyle = p.muted;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.fillText(`Raw: ${rawWrapped.toFixed(2)} rad`, dcx, infoY + 54);
      ctx.fillStyle = p.c;
      ctx.fillText(`Unwrapped: ${cur.pos.toFixed(2)} rad`, dcx, infoY + 72);

      shell.stats.innerHTML =
        `<span>Profile: <strong>${prof.tri ? 'Triangular (Vmax not reached)' : 'Trapezoidal'}</strong></span>` +
        `<span>Duration: <strong>${prof.T.toFixed(2)} s</strong></span>` +
        `<span>Turns k: <strong>${turns}</strong></span>` +
        `<span>θ(t): <strong>${cur.pos.toFixed(2)} rad</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => state.playing);
  }

  /* ==========================================================================
   * 8. Interactive 4-Bar Linkage Animator (/kinematics/transmissions/linkages/)
   * ======================================================================= */
  function mountFourBar(root) {
    const shell = createShell(
      root,
      '4-Bar Linkage Kinematics & Instantaneous Jacobian J(θ2)',
      'Animate crank θ2 and vary L1–L4 to inspect rocker motion and varying mechanical advantage dθ4/dθ2',
      360
    );

    const state = {
      playing: true,
      theta2: rad(45),
      L1: 100, // ground
      L2: 38,  // crank (input)
      L3: 88,  // coupler
      L4: 65,  // rocker (output)
    };

    let lc;
    addButton(
      shell.controls,
      'Pause',
      (btn) => {
        state.playing = !state.playing;
        btn.textContent = state.playing ? 'Pause' : 'Play';
        btn.classList.toggle('active', state.playing);
        lc.wake();
      },
      true
    );

    const sTh = addSlider(shell.controls, 'Crank θ2', 0, 360, 1, 45, (v) => `${v.toFixed(0)}°`, (v) => { state.theta2 = rad(v); lc.wake(); });
    addSlider(shell.controls, 'L1', 60, 140, 2, state.L1, (v) => `${v}`, (v) => { state.L1 = v; lc.wake(); });
    addSlider(shell.controls, 'L2', 20, 70, 1, state.L2, (v) => `${v}`, (v) => { state.L2 = v; lc.wake(); });
    addSlider(shell.controls, 'L3', 50, 140, 2, state.L3, (v) => `${v}`, (v) => { state.L3 = v; lc.wake(); });
    addSlider(shell.controls, 'L4', 35, 110, 1, state.L4, (v) => `${v}`, (v) => { state.L4 = v; lc.wake(); });

    function solveFourBar(th2) {
      const { L1, L2, L3, L4 } = state;
      const Ax = 0, Ay = 0;
      const Dx = L1, Dy = 0;
      const Bx = L2 * Math.cos(th2);
      const By = L2 * Math.sin(th2);
      const dx = Dx - Bx;
      const dy = Dy - By;
      const d = Math.hypot(dx, dy);

      if (d < 1e-4 || d >= L3 + L4 - 1e-3 || d <= Math.abs(L3 - L4) + 1e-3) {
        return { valid: false, A: [Ax, Ay], B: [Bx, By], D: [Dx, Dy] };
      }

      const a = (L3 * L3 - L4 * L4 + d * d) / (2 * d);
      const h = Math.sqrt(Math.max(0, L3 * L3 - a * a));
      const Px = Bx + (a / d) * dx;
      const Py = By + (a / d) * dy;
      // Open-branch assembly
      const Cx = Px - (h / d) * dy;
      const Cy = Py + (h / d) * dx;

      const th3 = Math.atan2(Cy - By, Cx - Bx);
      const th4 = Math.atan2(Cy - Dy, Cx - Dx);
      const denom = L4 * Math.sin(th3 - th4);
      const J = Math.abs(denom) > 1e-4 ? (L2 * Math.sin(th3 - th2)) / denom : NaN;
      // Transmission angle mu between coupler and rocker
      let mu = Math.abs(wrapPi(th4 - th3));
      if (mu > Math.PI / 2) mu = Math.PI - mu;

      return {
        valid: true,
        A: [Ax, Ay],
        B: [Bx, By],
        C: [Cx, Cy],
        D: [Dx, Dy],
        th3,
        th4,
        J,
        mu,
      };
    }

    function render(dt) {
      if (state.playing && dt > 0) {
        state.theta2 = wrap2Pi(state.theta2 + dt * 1.2);
        sTh.set(deg(state.theta2));
      }

      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const pad = 10;
      const leftW = Math.max(255, Math.min(370, Math.floor(w * 0.52)));
      const rightX = leftW + pad * 1.5;
      const rightW = w - rightX - pad;

      // Left Panel: Linkage Geometry
      drawPanelFrame(ctx, pad, pad, leftW - pad * 0.5, h - pad * 2, '4-BAR MECHANISM (L1 GROUND, L2 CRANK, L3 COUPLER, L4 ROCKER)', p);
      const maxSpan = state.L1 + state.L2 + state.L4;
      const sc = Math.min((leftW - 70) / (maxSpan * 0.95), (h - 90) / (Math.max(state.L2, state.L4, state.L3) * 2.1));
      const ox = pad + (leftW - pad * 0.5) * 0.5 - (state.L1 * sc) * 0.5;
      const oy = h * 0.62;
      const toScreen = (pt) => [ox + pt[0] * sc, oy - pt[1] * sc];

      const sol = solveFourBar(state.theta2);
      const pA = toScreen(sol.A);
      const pB = toScreen(sol.B);
      const pD = toScreen(sol.D);

      // Crank circle guide
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = p.grid;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(pA[0], pA[1], state.L2 * sc, 0, TAU);
      ctx.stroke();

      // Rocker reachable arc trace
      ctx.strokeStyle = p.cyan + '55';
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= 120; i++) {
        const s = solveFourBar((i / 120) * TAU);
        if (s.valid) {
          const pC = toScreen(s.C);
          if (!started) { ctx.moveTo(pC[0], pC[1]); started = true; }
          else ctx.lineTo(pC[0], pC[1]);
        } else {
          started = false;
        }
      }
      ctx.stroke();
      ctx.restore();

      // Ground link L1
      ctx.strokeStyle = p.axis;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pA[0], pA[1]);
      ctx.lineTo(pD[0], pD[1]);
      ctx.stroke();

      // Crank L2
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pA[0], pA[1]);
      ctx.lineTo(pB[0], pB[1]);
      ctx.stroke();

      if (sol.valid) {
        const pC = toScreen(sol.C);
        // Coupler L3
        ctx.strokeStyle = p.text;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(pB[0], pB[1]);
        ctx.lineTo(pC[0], pC[1]);
        ctx.stroke();

        // Rocker L4
        ctx.strokeStyle = p.cyan;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(pD[0], pD[1]);
        ctx.lineTo(pC[0], pC[1]);
        ctx.stroke();

        // Joint pins
        [pA, pB, pC, pD].forEach((pt, idx) => {
          ctx.beginPath();
          ctx.arc(pt[0], pt[1], idx === 0 || idx === 3 ? 5.5 : 4.5, 0, TAU);
          ctx.fillStyle = idx === 0 || idx === 3 ? p.panel : p.bg;
          ctx.fill();
          ctx.strokeStyle = idx === 0 || idx === 3 ? p.axis : p.accent;
          ctx.lineWidth = 2;
          ctx.stroke();
        });

        // Link labels
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = p.muted;
        ctx.fillText('L1', (pA[0] + pD[0]) / 2, pA[1] + 16);
        ctx.fillStyle = p.accent;
        ctx.fillText('L2', (pA[0] + pB[0]) / 2 - 10, (pA[1] + pB[1]) / 2 - 8);
        ctx.fillStyle = p.text;
        ctx.fillText('L3', (pB[0] + pC[0]) / 2, (pB[1] + pC[1]) / 2 - 10);
        ctx.fillStyle = p.cyan;
        ctx.fillText('L4', (pD[0] + pC[0]) / 2 + 12, (pD[1] + pC[1]) / 2);
      } else {
        ctx.fillStyle = p.err;
        ctx.font = '700 12px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('UNREACHABLE / LOCKED AT THIS θ2', pad + (leftW - pad * 0.5) / 2, pad + 50);
      }

      // Right Panel: Jacobian J(theta2) = d(theta4)/d(theta2)
      drawPanelFrame(ctx, rightX, pad, rightW, h - pad * 2, 'JACOBIAN J(θ2) = dθ4 / dθ2', p);
      const gx = rightX + 38;
      const gy = pad + 30;
      const gw = rightW - 50;
      const gh = h - pad * 2 - 52;

      // Pre-sample J(theta2) across 0..360°
      const samples = [];
      let jAbsMax = 1.0;
      for (let i = 0; i <= 180; i++) {
        const s = solveFourBar((i / 180) * TAU);
        const val = s.valid && Number.isFinite(s.J) ? clamp(s.J, -4, 4) : null;
        if (val !== null) jAbsMax = Math.max(jAbsMax, Math.abs(val));
        samples.push(val);
      }
      const jLim = Math.ceil(jAbsMax * 1.15 * 2) / 2;
      const mapY = (v) => gy + gh * (0.5 - v / (2 * jLim));

      [-jLim, 0, jLim].forEach((val) => {
        const y = mapY(val);
        ctx.strokeStyle = val === 0 ? p.axis : p.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx + gw, y);
        ctx.stroke();
        ctx.fillStyle = p.muted;
        ctx.font = '9px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(val.toFixed(1), gx - 6, y);
      });

      // Plot J curve
      ctx.strokeStyle = p.cyan;
      ctx.lineWidth = 2;
      ctx.beginPath();
      let drawing = false;
      samples.forEach((v, i) => {
        if (v === null) {
          drawing = false;
          return;
        }
        const x = gx + (i / 180) * gw;
        const y = mapY(v);
        if (!drawing) { ctx.moveTo(x, y); drawing = true; }
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      // Current theta2 cursor
      const curX = gx + (state.theta2 / TAU) * gw;
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(curX, gy);
      ctx.lineTo(curX, gy + gh);
      ctx.stroke();

      if (sol.valid && Number.isFinite(sol.J)) {
        const curY = mapY(clamp(sol.J, -jLim, jLim));
        ctx.beginPath();
        ctx.arc(curX, curY, 4.5, 0, TAU);
        ctx.fillStyle = p.accent;
        ctx.fill();
      }

      // X-axis labels
      ctx.fillStyle = p.muted;
      ctx.font = '9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      [0, 90, 180, 270, 360].forEach((d) => {
        ctx.fillText(`${d}°`, gx + (d / 360) * gw, gy + gh + 12);
      });

      const torqueMult = sol.valid && Math.abs(sol.J) > 1e-3 ? `${(1 / Math.abs(sol.J)).toFixed(2)}x` : '∞ (Toggle)';
      shell.stats.innerHTML =
        `<span>θ2: <strong>${deg(state.theta2).toFixed(1)}°</strong></span>` +
        `<span>θ4: <strong>${sol.valid ? deg(wrap2Pi(sol.th4)).toFixed(1) + '°' : '--'}</strong></span>` +
        `<span>J = dθ4/dθ2: <strong style="color:${p.cyan}">${sol.valid && Number.isFinite(sol.J) ? sol.J.toFixed(3) : '--'}</strong></span>` +
        `<span>Torque Ratio (1/|J|): <strong>${torqueMult}</strong></span>` +
        `<span>Trans. Angle μ: <strong>${sol.valid ? deg(sol.mu).toFixed(1) + '°' : '--'}</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => state.playing);
  }

  /* ==========================================================================
   * 9. Hall Effect 60-Deg Sector State Machine & Interpolation (/sensors/hall_sensors/)
   * ======================================================================= */
  function mountHallSectors(root) {
    const shell = createShell(
      root,
      '3-Phase Hall Effect 60-Deg Sectors & Velocity Interpolation',
      'Observe 6-step Hall transitions and linear phase interpolation between edges',
      350
    );

    const state = {
      playing: true,
      thetaE: rad(25),
      omegaE: 2.2,
      polePairs: 7,
      interpolate: true,
    };

    // Sector table matching docs/sensors/hall_sensors.md:
    // 1: 101 (0-60°), 2: 100 (60-120°), 3: 110 (120-180°),
    // 4: 010 (180-240°), 5: 011 (240-300°), 6: 001 (300-360°)
    const SECTORS = [
      { idx: 1, a: 1, b: 0, c: 1, code: '101' },
      { idx: 2, a: 1, b: 0, c: 0, code: '100' },
      { idx: 3, a: 1, b: 1, c: 0, code: '110' },
      { idx: 4, a: 0, b: 1, c: 0, code: '010' },
      { idx: 5, a: 0, b: 1, c: 1, code: '011' },
      { idx: 6, a: 0, b: 0, c: 1, code: '001' },
    ];

    let lc;
    const playBtn = addButton(shell.controls, 'Pause', () => {
      state.playing = !state.playing;
      playBtn.textContent = state.playing ? 'Pause' : 'Play';
      playBtn.classList.toggle('active', state.playing);
      lc.wake();
    }, true);

    const interpBtn = addButton(shell.controls, 'Interpolation: ON', () => {
      state.interpolate = !state.interpolate;
      interpBtn.textContent = state.interpolate ? 'Interpolation: ON' : 'Interpolation: OFF';
      interpBtn.classList.toggle('active', state.interpolate);
      lc.wake();
    }, true);

    addSlider(shell.controls, 'ω_e (rad/s)', 0.4, 8.0, 0.2, state.omegaE, (v) => v.toFixed(1), (v) => {
      state.omegaE = v;
    });
    addSlider(shell.controls, 'Pole Pairs', 1, 14, 1, state.polePairs, (v) => `${Math.round(v)}`, (v) => {
      state.polePairs = Math.round(v);
      lc.wake();
    });

    function render(dt) {
      if (state.playing && dt > 0) {
        state.thetaE = wrap2Pi(state.thetaE + state.omegaE * dt);
      }

      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const pad = 12;
      const leftW = Math.min(270, Math.floor(w * 0.39));
      const rightX = pad + leftW + 10;
      const rightW = w - rightX - pad;

      drawPanelFrame(ctx, pad, pad, leftW, h - pad * 2, '60-DEG ELECTRICAL SECTORS', p);
      drawPanelFrame(ctx, rightX, pad, rightW, h - pad * 2, 'HALL CHANNELS (A/B/C) & INTERPOLATION', p);

      const secIdx = Math.floor(wrap2Pi(state.thetaE) / (Math.PI / 3)) % 6;
      const sec = SECTORS[secIdx];
      const quantAngle = secIdx * (Math.PI / 3);

      // Left: 6-sector circle
      const cx = pad + leftW / 2;
      const cy = pad + (h - pad * 2) * 0.52;
      const R = Math.min(leftW * 0.36, (h - pad * 2) * 0.34);

      for (let i = 0; i < 6; i++) {
        const a0 = -i * (Math.PI / 3);
        const a1 = -(i + 1) * (Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, R, a1, a0);
        ctx.closePath();
        ctx.fillStyle = i === secIdx ? p.sectorFill : 'transparent';
        ctx.fill();
        ctx.strokeStyle = i === secIdx ? p.accent : p.border;
        ctx.lineWidth = i === secIdx ? 1.5 : 1;
        ctx.stroke();

        const midA = -(i + 0.5) * (Math.PI / 3);
        ctx.fillStyle = i === secIdx ? p.accent : p.muted;
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`S${i + 1}`, cx + Math.cos(midA) * (R * 0.68), cy + Math.sin(midA) * (R * 0.68));
        ctx.font = '9px ui-monospace, monospace';
        ctx.fillText(SECTORS[i].code, cx + Math.cos(midA) * (R * 1.15), cy + Math.sin(midA) * (R * 1.15));
      }

      // Hall sensor markers at 0, 120, 240 deg
      const hallPos = [
        { lbl: 'HA', ang: 0, val: sec.a, col: p.a },
        { lbl: 'HB', ang: rad(120), val: sec.b, col: p.b },
        { lbl: 'HC', ang: rad(240), val: sec.c, col: p.c },
      ];
      hallPos.forEach((hp) => {
        const hx = cx + Math.cos(-hp.ang) * (R * 0.94);
        const hy = cy + Math.sin(-hp.ang) * (R * 0.94);
        ctx.beginPath();
        ctx.arc(hx, hy, 5.5, 0, TAU);
        ctx.fillStyle = hp.val ? hp.col : p.panel;
        ctx.fill();
        ctx.strokeStyle = hp.col;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      });

      // Quantized sector vector (muted dashed)
      const qx = cx + Math.cos(-quantAngle) * (R * 0.52);
      const qy = cy + Math.sin(-quantAngle) * (R * 0.52);
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = p.muted;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(qx, qy);
      ctx.stroke();
      ctx.restore();

      // True / interpolated electrical angle vector
      const rx = cx + Math.cos(-state.thetaE) * (R * 0.82);
      const ry = cy + Math.sin(-state.thetaE) * (R * 0.82);
      drawArrow(ctx, cx, cy, rx, ry, state.interpolate ? p.cyan : p.accent, 2.4, 7);

      // Right: Hall A, B, C timing + angle staircase vs interpolated ramp
      const gx = rightX + 38;
      const gw = rightW - 54;
      const topY = pad + 32;
      const chH = 26;
      const chGap = 12;

      const chMeta = [
        { name: 'Hall A', key: 'a', col: p.a },
        { name: 'Hall B', key: 'b', col: p.b },
        { name: 'Hall C', key: 'c', col: p.c },
      ];
      chMeta.forEach((ch, ci) => {
        const y0 = topY + ci * (chH + chGap);
        ctx.fillStyle = ch.col;
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(ch.name, gx - 6, y0 + chH * 0.5);

        ctx.strokeStyle = p.grid;
        ctx.lineWidth = 1;
        ctx.strokeRect(gx, y0, gw, chH);

        ctx.strokeStyle = ch.col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let s = 0; s < 6; s++) {
          const x0 = gx + (s / 6) * gw;
          const x1 = gx + ((s + 1) / 6) * gw;
          const v = SECTORS[s][ch.key];
          const yy = v ? y0 + 5 : y0 + chH - 5;
          if (s === 0) ctx.moveTo(x0, yy);
          else ctx.lineTo(x0, yy);
          ctx.lineTo(x1, yy);
        }
        ctx.stroke();
      });

      // Bottom plot: Quantized vs Interpolated electrical angle
      const ay = topY + 3 * (chH + chGap) + 12;
      const ah = h - pad * 2 - (ay - pad) - 26;
      ctx.fillStyle = p.muted;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('θ_e', gx - 6, ay + ah * 0.5);
      ctx.strokeStyle = p.border;
      ctx.strokeRect(gx, ay, gw, ah);

      // Quantized staircase
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let s = 0; s < 6; s++) {
        const x0 = gx + (s / 6) * gw;
        const x1 = gx + ((s + 1) / 6) * gw;
        const yy = ay + ah - (s / 6) * ah;
        if (s === 0) ctx.moveTo(x0, yy);
        else ctx.lineTo(x0, yy);
        ctx.lineTo(x1, yy);
      }
      ctx.stroke();

      // Interpolated ramp
      if (state.interpolate) {
        ctx.strokeStyle = p.cyan;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(gx, ay + ah);
        ctx.lineTo(gx + gw, ay);
        ctx.stroke();
      }

      // Live cursor
      const curX = gx + (wrap2Pi(state.thetaE) / TAU) * gw;
      ctx.strokeStyle = p.text;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(curX, topY);
      ctx.lineTo(curX, ay + ah);
      ctx.stroke();

      ctx.fillStyle = p.muted;
      ctx.font = '9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      [0, 60, 120, 180, 240, 300, 360].forEach((d) => {
        ctx.fillText(`${d}°`, gx + (d / 360) * gw, ay + ah + 5);
      });

      const thetaM = wrap2Pi(state.thetaE / state.polePairs);
      shell.stats.innerHTML =
        `<span>Sector: <strong style="color:${p.accent}">S${sec.idx} (0b${sec.code})</strong></span>` +
        `<span>Quantized θe: <strong>${deg(quantAngle).toFixed(0)}°</strong></span>` +
        `<span>${state.interpolate ? 'Interpolated' : 'Active'} θe: <strong style="color:${p.cyan}">${deg(state.interpolate ? state.thetaE : quantAngle).toFixed(1)}°</strong></span>` +
        `<span>Mech θm (PP=${state.polePairs}): <strong>${deg(thetaM).toFixed(1)}°</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => state.playing);
  }

  /* ==========================================================================
   * 10. Stepper Microstepping vs Closed-Loop FOC (/actuators/stepper/ & hybrid_stepper/)
   * ======================================================================= */
  function mountStepperMicrostep(root) {
    const shell = createShell(
      root,
      '2-Phase Stepper Microstepping & FOC Load-Angle',
      'Compare quantized open-loop microsteps against continuous 90-deg FOC torque vector',
      350
    );

    const MODES = [
      { label: 'Full (1x)', steps: 4 },
      { label: 'Half (2x)', steps: 8 },
      { label: '1/4 Step', steps: 16 },
      { label: '1/8 Step', steps: 32 },
      { label: '1/16 Step', steps: 64 },
      { label: 'FOC (Continuous)', steps: 0 },
    ];

    const state = {
      playing: true,
      modeIdx: 2,
      thetaCmd: rad(30),
      omega: 1.4,
      loadTorque: 0.35,
    };

    let lc;
    const playBtn = addButton(shell.controls, 'Pause', () => {
      state.playing = !state.playing;
      playBtn.textContent = state.playing ? 'Pause' : 'Play';
      playBtn.classList.toggle('active', state.playing);
      lc.wake();
    }, true);

    const modeBtn = addButton(shell.controls, `Mode: ${MODES[state.modeIdx].label}`, () => {
      state.modeIdx = (state.modeIdx + 1) % MODES.length;
      modeBtn.textContent = `Mode: ${MODES[state.modeIdx].label}`;
      lc.wake();
    }, true);

    addSlider(shell.controls, 'Speed (rad/s)', 0.2, 5.0, 0.2, state.omega, (v) => v.toFixed(1), (v) => {
      state.omega = v;
    });
    addSlider(shell.controls, 'Load Torque (pu)', 0.0, 1.15, 0.05, state.loadTorque, (v) => v.toFixed(2), (v) => {
      state.loadTorque = v;
      lc.wake();
    });

    function quantizeAngle(ang, steps) {
      if (steps <= 0) return wrap2Pi(ang);
      const stepSize = TAU / steps;
      return wrap2Pi(Math.round(ang / stepSize) * stepSize);
    }

    function render(dt) {
      if (state.playing && dt > 0) {
        state.thetaCmd = wrap2Pi(state.thetaCmd + state.omega * dt);
      }

      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const pad = 12;
      const leftW = Math.min(260, Math.floor(w * 0.38));
      const rightX = pad + leftW + 10;
      const rightW = w - rightX - pad;

      drawPanelFrame(ctx, pad, pad, leftW, h - pad * 2, '2-PHASE STATOR FLUX & ROTOR', p);
      drawPanelFrame(ctx, rightX, pad, rightW, h - pad * 2, 'PHASE A / PHASE B CURRENT WAVEFORMS', p);

      const mode = MODES[state.modeIdx];
      const isFoc = mode.steps === 0;
      const thetaFlux = isFoc ? state.thetaCmd : quantizeAngle(state.thetaCmd, mode.steps);
      const stalled = !isFoc && state.loadTorque > 1.0;
      const loadAngle = isFoc ? Math.PI / 2 : (stalled ? rad(125) : Math.asin(clamp(state.loadTorque, 0, 1)));
      const thetaRotor = wrap2Pi(thetaFlux - loadAngle);

      // Left panel: 2-phase stator axes
      const cx = pad + leftW / 2;
      const cy = pad + (h - pad * 2) * 0.54;
      const R = Math.min(leftW * 0.35, (h - pad * 2) * 0.34);

      ctx.strokeStyle = p.axis;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - R * 1.1, cy);
      ctx.lineTo(cx + R * 1.1, cy);
      ctx.moveTo(cx, cy - R * 1.1);
      ctx.lineTo(cx, cy + R * 1.1);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.strokeStyle = p.border;
      ctx.stroke();

      ctx.fillStyle = p.a;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('A+', cx + R + 4, cy - 6);
      ctx.fillStyle = p.b;
      ctx.textAlign = 'center';
      ctx.fillText('B+', cx, cy - R - 10);

      // Rotor axis
      const rx = cx + Math.cos(-thetaRotor) * (R * 0.72);
      const ry = cy + Math.sin(-thetaRotor) * (R * 0.72);
      drawArrow(ctx, cx, cy, rx, ry, stalled ? p.err : p.cyan, 2.5, 7);

      // Stator flux vector
      const sx = cx + Math.cos(-thetaFlux) * (R * 0.92);
      const sy = cy + Math.sin(-thetaFlux) * (R * 0.92);
      drawArrow(ctx, cx, cy, sx, sy, p.accent, 2.5, 8);

      // Status badge
      ctx.fillStyle = stalled ? p.errFill : (isFoc ? p.okFill : p.blueFill);
      ctx.fillRect(pad + 10, h - pad - 28, leftW - 20, 20);
      ctx.fillStyle = stalled ? p.err : (isFoc ? p.ok : p.c);
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        stalled ? 'STALL: PULL-OUT TORQUE EXCEEDED' : isFoc ? 'CLOSED-LOOP FOC (90° OPTIMAL)' : `OPEN-LOOP ${mode.label.toUpperCase()}`,
        cx,
        h - pad - 18
      );

      // Right panel: Ia = cos(theta), Ib = sin(theta)
      const gx = rightX + 36;
      const gw = rightW - 50;
      const gy = pad + 34;
      const gh = h - pad * 2 - 64;
      const midY = gy + gh / 2;

      ctx.strokeStyle = p.axis;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx, midY);
      ctx.lineTo(gx + gw, midY);
      ctx.stroke();
      ctx.strokeStyle = p.border;
      ctx.strokeRect(gx, gy, gw, gh);

      const ampScale = isFoc ? clamp(0.25 + state.loadTorque * 0.75, 0.25, 1.0) : 1.0;

      // Phase A & B curves
      [
        { fn: Math.cos, col: p.a },
        { fn: Math.sin, col: p.b },
      ].forEach(({ fn, col }) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        const N = 180;
        for (let i = 0; i <= N; i++) {
          const ang = (i / N) * TAU;
          const qAng = isFoc ? ang : quantizeAngle(ang, mode.steps);
          const val = ampScale * fn(qAng);
          const x = gx + (i / N) * gw;
          const y = midY - val * (gh * 0.42);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      });

      const curX = gx + (wrap2Pi(state.thetaCmd) / TAU) * gw;
      ctx.strokeStyle = p.text;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(curX, gy);
      ctx.lineTo(curX, gy + gh);
      ctx.stroke();

      ctx.fillStyle = p.muted;
      ctx.font = '9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      [0, 90, 180, 270, 360].forEach((d) => {
        ctx.fillText(`${d}°`, gx + (d / 360) * gw, gy + gh + 6);
      });

      const iA = ampScale * Math.cos(thetaFlux);
      const iB = ampScale * Math.sin(thetaFlux);
      shell.stats.innerHTML =
        `<span>Mode: <strong>${mode.label}</strong></span>` +
        `<span>θe: <strong>${deg(thetaFlux).toFixed(1)}°</strong></span>` +
        `<span>Ia: <strong style="color:${p.a}">${iA.toFixed(2)} pu</strong></span>` +
        `<span>Ib: <strong style="color:${p.b}">${iB.toFixed(2)} pu</strong></span>` +
        `<span>Load Angle δ: <strong style="color:${stalled ? p.err : p.cyan}">${deg(loadAngle).toFixed(1)}°</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => state.playing);
  }

  /* ==========================================================================
   * 11. Linear Gear Backlash & Torsional Compliance (/kinematics/transmissions/linear_gear/)
   * ======================================================================= */
  function mountLinearGearBacklash(root) {
    const shell = createShell(
      root,
      'Linear Gear Backlash & Torsional Compliance',
      'Visualize deadband hysteresis, tanh smoothing, and elastic flex feedforward',
      350
    );

    const state = {
      playing: true,
      t: 0,
      ratio: 10.0,
      backlashMrad: 20.0, // exaggerated slightly for clear visual scale (20 mrad = 1.15 deg)
      loadTorque: 5.0,
      stiffness: 500.0,
      compensate: true,
    };

    let lc;
    const playBtn = addButton(shell.controls, 'Pause', () => {
      state.playing = !state.playing;
      playBtn.textContent = state.playing ? 'Pause' : 'Play';
      playBtn.classList.toggle('active', state.playing);
      lc.wake();
    }, true);

    const compBtn = addButton(shell.controls, 'Compensation: ON', () => {
      state.compensate = !state.compensate;
      compBtn.textContent = state.compensate ? 'Compensation: ON' : 'Compensation: OFF';
      compBtn.classList.toggle('active', state.compensate);
      lc.wake();
    }, true);

    addSlider(shell.controls, 'Ratio R', 2, 50, 1, state.ratio, (v) => `${Math.round(v)}:1`, (v) => {
      state.ratio = v;
      lc.wake();
    });
    addSlider(shell.controls, 'Backlash δ (mrad)', 0, 50, 1, state.backlashMrad, (v) => `${Math.round(v)}`, (v) => {
      state.backlashMrad = v;
      lc.wake();
    });
    addSlider(shell.controls, 'Load τ_j (Nm)', -15, 15, 0.5, state.loadTorque, (v) => v.toFixed(1), (v) => {
      state.loadTorque = v;
      lc.wake();
    });

    function render(dt) {
      if (state.playing && dt > 0) {
        state.t += dt * 1.4;
      }

      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const pad = 12;
      const leftW = Math.min(255, Math.floor(w * 0.37));
      const rightX = pad + leftW + 10;
      const rightW = w - rightX - pad;

      drawPanelFrame(ctx, pad, pad, leftW, h - pad * 2, 'PINION & OUTPUT GEAR MESH', p);
      drawPanelFrame(ctx, rightX, pad, rightW, h - pad * 2, 'HYSTERESIS & COMPENSATED OUTPUT', p);

      const omegaM = Math.cos(state.t) * 2.0;
      const thetaM = Math.sin(state.t) * 1.8; // rad
      const deltaRad = state.backlashMrad * 0.001;
      const dBacklash = deltaRad * Math.tanh(omegaM / 0.25);
      const dFlex = state.loadTorque / state.stiffness;
      const rawJoint = thetaM / state.ratio;
      const compJoint = (thetaM - dBacklash) / state.ratio - dFlex;

      // Left: Gear mesh visual
      const cx = pad + leftW / 2;
      const cy = pad + (h - pad * 2) * 0.52;
      const rPinion = 32;
      const rGear = 66;
      const pY = cy - rPinion - 6;
      const gY = cy + rGear - 12;

      // Pinion
      ctx.beginPath();
      ctx.arc(cx, pY, rPinion, 0, TAU);
      ctx.fillStyle = p.blueFill;
      ctx.fill();
      ctx.strokeStyle = p.c;
      ctx.lineWidth = 2;
      ctx.stroke();
      drawArrow(ctx, cx, pY, cx + Math.cos(thetaM) * (rPinion * 0.8), pY + Math.sin(thetaM) * (rPinion * 0.8), p.c, 2, 6);

      // Output Gear
      ctx.beginPath();
      ctx.arc(cx, gY, rGear, 0, TAU);
      ctx.fillStyle = p.okFill;
      ctx.fill();
      ctx.strokeStyle = p.ok;
      ctx.lineWidth = 2;
      ctx.stroke();
      const visJoint = (state.compensate ? compJoint : rawJoint) * 4.0;
      drawArrow(ctx, cx, gY, cx + Math.cos(visJoint) * (rGear * 0.78), gY + Math.sin(visJoint) * (rGear * 0.78), p.ok, 2.2, 6);

      // Backlash gap indicator at mesh
      const gapW = Math.max(2, state.backlashMrad * 0.45);
      ctx.fillStyle = p.errFill;
      ctx.fillRect(cx - gapW / 2, (pY + rPinion + gY - rGear) / 2 - 4, gapW, 8);
      ctx.strokeStyle = p.err;
      ctx.strokeRect(cx - gapW / 2, (pY + rPinion + gY - rGear) / 2 - 4, gapW, 8);

      // Right: Hysteresis curve
      const gx = rightX + 42;
      const gw = rightW - 58;
      const gy = pad + 32;
      const gh = h - pad * 2 - 58;
      const midX = gx + gw / 2;
      const midY = gy + gh / 2;

      ctx.strokeStyle = p.axis;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx, midY);
      ctx.lineTo(gx + gw, midY);
      ctx.moveTo(midX, gy);
      ctx.lineTo(midX, gy + gh);
      ctx.stroke();
      ctx.strokeStyle = p.border;
      ctx.strokeRect(gx, gy, gw, gh);

      const xScale = gw / 4.0; // +/- 2 rad motor
      const yScale = gh / (4.0 / state.ratio);

      // Ideal linear line
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = p.muted;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(gx, gy + gh);
      ctx.lineTo(gx + gw, gy);
      ctx.stroke();
      ctx.restore();

      // Forward & reverse hysteresis branches
      const shiftX = (deltaRad * 6) * xScale;
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(gx, gy + gh);
      ctx.lineTo(gx + gw - shiftX, gy);
      ctx.moveTo(gx + shiftX, gy + gh);
      ctx.lineTo(gx + gw, gy);
      ctx.stroke();

      // Live dot
      const dotX = midX + clamp(thetaM, -1.9, 1.9) * xScale;
      const dotVal = state.compensate ? compJoint : rawJoint;
      const dotY = midY - clamp(dotVal, -1.9 / state.ratio, 1.9 / state.ratio) * yScale;
      ctx.beginPath();
      ctx.arc(dotX, dotY, 5, 0, TAU);
      ctx.fillStyle = state.compensate ? p.ok : p.err;
      ctx.fill();

      shell.stats.innerHTML =
        `<span>θm: <strong>${thetaM.toFixed(2)} rad</strong></span>` +
        `<span>Δθ_backlash: <strong style="color:${p.accent}">${(dBacklash * 1000).toFixed(1)} mrad</strong></span>` +
        `<span>Δθ_flex: <strong>${(dFlex * 1000).toFixed(1)} mrad</strong></span>` +
        `<span>θj (Comp): <strong style="color:${p.ok}">${compJoint.toFixed(3)} rad</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => state.playing);
  }

  /* ==========================================================================
   * 12. Coupled Differential 2x2 Wrist / Gimbal (/kinematics/transmissions/differential/)
   * ======================================================================= */
  function mountCoupledDiff(root) {
    const shell = createShell(
      root,
      'Coupled 2x2 Differential Wrist / Gimbal Kinematics',
      'Explore coupled motor-space [θm1, θm2] vs joint-space [Pitch α, Roll β]',
      350
    );

    const state = {
      autoSweep: true,
      t: 0,
      pitch: 0.25,
      roll: -0.2,
      ratio: 2.0,
    };

    let lc;
    const sweepBtn = addButton(shell.controls, 'Auto Sweep', () => {
      state.autoSweep = !state.autoSweep;
      sweepBtn.classList.toggle('active', state.autoSweep);
      lc.wake();
    }, true);

    const pS = addSlider(shell.controls, 'Pitch α (rad)', -1.2, 1.2, 0.05, state.pitch, (v) => v.toFixed(2), (v) => {
      state.autoSweep = false;
      sweepBtn.classList.remove('active');
      state.pitch = v;
      lc.wake();
    });
    const rS = addSlider(shell.controls, 'Roll β (rad)', -1.2, 1.2, 0.05, state.roll, (v) => v.toFixed(2), (v) => {
      state.autoSweep = false;
      sweepBtn.classList.remove('active');
      state.roll = v;
      lc.wake();
    });
    addSlider(shell.controls, 'Ratio R', 1, 10, 0.5, state.ratio, (v) => `${v.toFixed(1)}:1`, (v) => {
      state.ratio = v;
      lc.wake();
    });

    function render(dt) {
      if (state.autoSweep && dt > 0) {
        state.t += dt;
        state.pitch = 0.85 * Math.sin(state.t * 1.1);
        state.roll = 0.85 * Math.cos(state.t * 1.6);
        pS.set(state.pitch);
        rS.set(state.roll);
      }

      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const pad = 12;
      const leftW = Math.min(265, Math.floor(w * 0.39));
      const rightX = pad + leftW + 10;
      const rightW = w - rightX - pad;

      drawPanelFrame(ctx, pad, pad, leftW, h - pad * 2, 'DIFFERENTIAL GIMBAL ORIENTATION', p);
      drawPanelFrame(ctx, rightX, pad, rightW, h - pad * 2, 'MOTOR SPACE [θm1, θm2] MAPPING', p);

      // Inverse kinematics: theta_m1 = R*(alpha + beta), theta_m2 = R*(alpha - beta)
      const m1 = state.ratio * (state.pitch + state.roll);
      const m2 = state.ratio * (state.pitch - state.roll);

      // Left: 2D gimbal horizon + roll tilt + pitch offset
      const cx = pad + leftW / 2;
      const cy = pad + (h - pad * 2) * 0.54;
      const R = Math.min(leftW * 0.34, (h - pad * 2) * 0.34);

      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.fillStyle = p.panel;
      ctx.fill();
      ctx.strokeStyle = p.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(state.roll);
      const pitchPx = clamp(state.pitch / 1.2, -1, 1) * (R * 0.55);
      ctx.strokeStyle = p.cyan;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-R * 0.72, -pitchPx);
      ctx.lineTo(R * 0.72, -pitchPx);
      ctx.stroke();

      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.arc(0, -pitchPx, 6, 0, TAU);
      ctx.fill();
      ctx.restore();

      // Right: (theta_m1, theta_m2) plane with rotated joint-space diamond
      const gx = rightX + 42;
      const gw = rightW - 58;
      const gy = pad + 32;
      const gh = h - pad * 2 - 58;
      const mx = gx + gw / 2;
      const my = gy + gh / 2;
      const span = Math.min(gw, gh) * 0.42;

      ctx.strokeStyle = p.axis;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx, my);
      ctx.lineTo(gx + gw, my);
      ctx.moveTo(mx, gy);
      ctx.lineTo(mx, gy + gh);
      ctx.stroke();
      ctx.strokeStyle = p.border;
      ctx.strokeRect(gx, gy, gw, gh);

      // Diamond boundary for |alpha| <= 1.2, |beta| <= 1.2
      const maxM = state.ratio * 2.4;
      const toX = (v) => mx + (v / maxM) * span;
      const toY = (v) => my - (v / maxM) * span;

      ctx.beginPath();
      ctx.moveTo(toX(state.ratio * 2.4), toY(0));
      ctx.lineTo(toX(0), toY(state.ratio * 2.4));
      ctx.lineTo(toX(-state.ratio * 2.4), toY(0));
      ctx.lineTo(toX(0), toY(-state.ratio * 2.4));
      ctx.closePath();
      ctx.fillStyle = p.blueFill;
      ctx.fill();
      ctx.strokeStyle = p.c;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Current motor vector
      const px = toX(m1);
      const py = toY(m2);
      drawArrow(ctx, mx, my, px, py, p.accent, 2.2, 7);

      ctx.fillStyle = p.muted;
      ctx.font = '9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('θm1 = R(α + β)', mx, gy + gh + 10);

      shell.stats.innerHTML =
        `<span>Pitch α: <strong style="color:${p.cyan}">${state.pitch.toFixed(2)} rad</strong></span>` +
        `<span>Roll β: <strong style="color:${p.accent}">${state.roll.toFixed(2)} rad</strong></span>` +
        `<span>θm1: <strong>${m1.toFixed(2)} rad</strong></span>` +
        `<span>θm2: <strong>${m2.toFixed(2)} rad</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => state.autoSweep);
  }

  /* ==========================================================================
   * 13. 6-PWM Complementary Gate Drive & Hardware Dead-Time (/drivers/bldc_drivers/)
   * ======================================================================= */
  function mountPwmDeadtime(root) {
    const shell = createShell(
      root,
      '6-PWM Complementary Gate Drive & Hardware Dead-Time',
      'Inspect center-aligned PWM carrier, INH/INL dead-time blanking, and shoot-through margin',
      350
    );

    const state = {
      duty: 0.62,
      deadNs: 200,
      freqKhz: 25,
    };

    let lc;
    addSlider(shell.controls, 'Duty Cycle', 0.1, 0.9, 0.02, state.duty, (v) => `${Math.round(v * 100)}%`, (v) => {
      state.duty = v;
      lc.wake();
    });
    addSlider(shell.controls, 'Dead-Time (ns)', 0, 500, 10, state.deadNs, (v) => `${Math.round(v)} ns`, (v) => {
      state.deadNs = v;
      lc.wake();
    });
    addSlider(shell.controls, 'f_pwm (kHz)', 10, 40, 1, state.freqKhz, (v) => `${Math.round(v)} kHz`, (v) => {
      state.freqKhz = v;
      lc.wake();
    });

    function render() {
      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const pad = 12;
      const leftW = Math.min(235, Math.floor(w * 0.34));
      const rightX = pad + leftW + 10;
      const rightW = w - rightX - pad;

      drawPanelFrame(ctx, pad, pad, leftW, h - pad * 2, 'HALF-BRIDGE LEG', p);
      drawPanelFrame(ctx, rightX, pad, rightW, h - pad * 2, 'CENTER-ALIGNED CARRIER & DEAD-TIME', p);

      const cx = pad + leftW / 2;
      const topY = pad + 44;
      const botY = h - pad - 44;
      const midY = (topY + botY) / 2;
      const noDead = state.deadNs < 20;

      // DC Rail & GND
      ctx.strokeStyle = p.a;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 45, topY);
      ctx.lineTo(cx + 45, topY);
      ctx.stroke();
      ctx.fillStyle = p.a;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('V_DC', cx, topY - 12);

      // High-side & Low-side FET boxes
      ctx.fillStyle = noDead ? p.errFill : p.highFill;
      ctx.strokeStyle = noDead ? p.err : p.c;
      ctx.fillRect(cx - 32, topY + 18, 64, 40);
      ctx.strokeRect(cx - 32, topY + 18, 64, 40);
      ctx.fillStyle = p.text;
      ctx.fillText('HS FET (INH)', cx, topY + 41);

      ctx.fillStyle = noDead ? p.errFill : p.lowFill;
      ctx.strokeStyle = noDead ? p.err : p.ok;
      ctx.fillRect(cx - 32, botY - 58, 64, 40);
      ctx.strokeRect(cx - 32, botY - 58, 64, 40);
      ctx.fillStyle = p.text;
      ctx.fillText('LS FET (INL)', cx, botY - 35);

      ctx.strokeStyle = p.axis;
      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx, topY + 18);
      ctx.moveTo(cx, topY + 58);
      ctx.lineTo(cx, botY - 58);
      ctx.moveTo(cx, botY - 18);
      ctx.lineTo(cx, botY);
      ctx.moveTo(cx, midY);
      ctx.lineTo(cx + 68, midY);
      ctx.stroke();

      ctx.fillStyle = p.accent;
      ctx.textAlign = 'left';
      ctx.fillText('Phase U', cx + 44, midY - 10);

      // Status banner
      ctx.fillStyle = noDead ? p.errFill : p.okFill;
      ctx.fillRect(pad + 10, h - pad - 28, leftW - 20, 20);
      ctx.fillStyle = noDead ? p.err : p.ok;
      ctx.textAlign = 'center';
      ctx.fillText(noDead ? 'WARN: SHOOT-THROUGH RISK' : `SAFE BLANKING (${state.deadNs} ns)`, cx, h - pad - 15);

      // Right: Carrier + INH + INL
      const gx = rightX + 42;
      const gw = rightW - 56;
      const carY = pad + 32;
      const carH = 72;

      ctx.strokeStyle = p.border;
      ctx.strokeRect(gx, carY, gw, carH);
      // Triangle carrier
      ctx.strokeStyle = p.muted;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(gx, carY + carH);
      ctx.lineTo(gx + gw * 0.5, carY);
      ctx.lineTo(gx + gw, carY + carH);
      ctx.stroke();

      // Duty reference line
      const refY = carY + carH * (1 - state.duty);
      ctx.strokeStyle = p.accent;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(gx, refY);
      ctx.lineTo(gx + gw, refY);
      ctx.stroke();
      ctx.setLineDash([]);

      // INH & INL traces
      const dtFrac = clamp((state.deadNs * 0.001) * state.freqKhz * 0.06, 0, 0.12);
      const tOn = 0.5 * (1 - state.duty);
      const tOff = 1 - tOn;

      const drawTrace = (y0, hTrace, col, lo1, hi1, invert) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        const N = 200;
        for (let i = 0; i <= N; i++) {
          const u = i / N;
          let on = u >= lo1 && u <= hi1;
          if (invert) on = u < lo1 - dtFrac || u > hi1 + dtFrac;
          const x = gx + u * gw;
          const y = on ? y0 + 4 : y0 + hTrace - 4;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      };

      const inhY = carY + carH + 20;
      const inlY = inhY + 46;
      const trH = 32;

      // Dead-time shading bands
      if (dtFrac > 0.002) {
        ctx.fillStyle = p.deadFill;
        ctx.fillRect(gx + (tOn - dtFrac) * gw, inhY, dtFrac * gw, inlY + trH - inhY);
        ctx.fillRect(gx + tOff * gw, inhY, dtFrac * gw, inlY + trH - inhY);
      }

      drawTrace(inhY, trH, p.c, tOn, tOff, false);
      drawTrace(inlY, trH, p.ok, tOn, tOff, true);

      ctx.fillStyle = p.c;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('INH', gx - 6, inhY + 18);
      ctx.fillStyle = p.ok;
      ctx.fillText('INL', gx - 6, inlY + 18);

      const periodNs = 1e6 / state.freqKhz;
      const effDuty = clamp(state.duty - (2 * state.deadNs) / periodNs, 0, 1);
      shell.stats.innerHTML =
        `<span>Cmd Duty: <strong>${(state.duty * 100).toFixed(0)}%</strong></span>` +
        `<span>Dead-Time: <strong style="color:${noDead ? p.err : p.ok}">${state.deadNs} ns</strong></span>` +
        `<span>f_pwm: <strong>${state.freqKhz} kHz (${(periodNs / 1000).toFixed(1)} μs)</strong></span>` +
        `<span>Eff. Duty: <strong>${(effDuty * 100).toFixed(1)}%</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => false);
  }

  /* ==========================================================================
   * 14. Brushed DC H-Bridge (1-PWM vs 2-PWM) (/actuators/dc_motors/)
   * ======================================================================= */
  function mountDcHbridge(root) {
    const shell = createShell(
      root,
      'Brushed DC H-Bridge (1-PWM Sign-Magnitude vs 2-PWM)',
      'Adjust voltage command and toggle modulation topology to inspect active FET paths',
      350
    );

    const state = {
      mode2Pwm: false,
      vCmd: 7.2,
      vBus: 12.0,
    };

    let lc;
    const modeBtn = addButton(shell.controls, 'Mode: 1-PWM (Sign-Mag)', () => {
      state.mode2Pwm = !state.mode2Pwm;
      modeBtn.textContent = state.mode2Pwm ? 'Mode: 2-PWM (Complementary)' : 'Mode: 1-PWM (Sign-Mag)';
      lc.wake();
    }, true);

    addSlider(shell.controls, 'V_cmd (V)', -24, 24, 0.4, state.vCmd, (v) => `${v.toFixed(1)} V`, (v) => {
      state.vCmd = v;
      lc.wake();
    });
    addSlider(shell.controls, 'V_bus (V)', 6, 24, 1, state.vBus, (v) => `${Math.round(v)} V`, (v) => {
      state.vBus = v;
      lc.wake();
    });

    function render() {
      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const pad = 12;
      const leftW = Math.min(285, Math.floor(w * 0.43));
      const rightX = pad + leftW + 10;
      const rightW = w - rightX - pad;

      drawPanelFrame(ctx, pad, pad, leftW, h - pad * 2, 'H-BRIDGE CURRENT PATH (Q1-Q4)', p);
      drawPanelFrame(ctx, rightX, pad, rightW, h - pad * 2, 'GATE SIGNALS & MOTOR VOLTAGE', p);

      const vClamped = clamp(state.vCmd, -state.vBus, state.vBus);
      const dutySigned = vClamped / state.vBus;
      const fwd = dutySigned >= 0;
      const zero = Math.abs(dutySigned) < 0.02;

      // Left: H-Bridge schematic
      const cx = pad + leftW / 2;
      const cy = pad + (h - pad * 2) * 0.52;
      const lx = cx - 64;
      const rx = cx + 64;
      const ty = cy - 58;
      const by = cy + 58;

      const drawFet = (x, y, label, active) => {
        ctx.fillStyle = active ? p.okFill : p.panel;
        ctx.strokeStyle = active ? p.ok : p.border;
        ctx.lineWidth = active ? 2 : 1.2;
        ctx.fillRect(x - 24, y - 16, 48, 32);
        ctx.strokeRect(x - 24, y - 16, 48, 32);
        ctx.fillStyle = active ? p.ok : p.muted;
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x, y);
      };

      // Rails & legs
      ctx.strokeStyle = p.axis;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(lx, ty - 28);
      ctx.lineTo(rx, ty - 28);
      ctx.moveTo(lx, ty - 28);
      ctx.lineTo(lx, by + 28);
      ctx.moveTo(rx, ty - 28);
      ctx.lineTo(rx, by + 28);
      ctx.moveTo(lx, by + 28);
      ctx.lineTo(rx, by + 28);
      ctx.moveTo(lx, cy);
      ctx.lineTo(rx, cy);
      ctx.stroke();

      drawFet(lx, ty, 'Q1 (HA)', !zero && fwd);
      drawFet(rx, ty, 'Q3 (HB)', !zero && !fwd);
      drawFet(lx, by, 'Q2 (LA)', !zero && !fwd);
      drawFet(rx, by, 'Q4 (LB)', !zero && fwd);

      // Motor circle
      ctx.beginPath();
      ctx.arc(cx, cy, 22, 0, TAU);
      ctx.fillStyle = p.panel;
      ctx.fill();
      ctx.strokeStyle = zero ? p.muted : (fwd ? p.c : p.accent);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = p.text;
      ctx.font = '700 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('M', cx, cy);

      if (!zero) {
        drawArrow(ctx, fwd ? lx + 26 : rx - 26, cy - 28, fwd ? rx - 26 : lx + 26, cy - 28, fwd ? p.c : p.accent, 2, 6);
      }

      // Right: Gate waveform bars
      const gx = rightX + 54;
      const gw = rightW - 72;
      const gy = pad + 38;

      const pwmA = state.mode2Pwm ? 0.5 + 0.5 * dutySigned : (fwd ? Math.abs(dutySigned) : 0);
      const pwmB = state.mode2Pwm ? 0.5 - 0.5 * dutySigned : (fwd ? 0 : Math.abs(dutySigned));

      const bars = [
        { lbl: state.mode2Pwm ? 'PWM_A' : 'PWM', val: state.mode2Pwm ? pwmA : Math.abs(dutySigned), col: p.c },
        { lbl: state.mode2Pwm ? 'PWM_B' : 'DIR', val: state.mode2Pwm ? pwmB : (fwd ? 1 : 0), col: p.accent },
      ];

      bars.forEach((b, i) => {
        const y = gy + i * 56;
        ctx.fillStyle = b.col;
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.fillText(b.lbl, gx - 8, y + 14);
        ctx.strokeStyle = p.border;
        ctx.strokeRect(gx, y, gw, 26);
        ctx.fillStyle = b.col;
        ctx.fillRect(gx, y, gw * clamp(b.val, 0, 1), 26);
      });

      // V_motor summary bar
      const vy = gy + 128;
      ctx.fillStyle = p.muted;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('V_motor', gx - 8, vy + 14);
      ctx.strokeStyle = p.border;
      ctx.strokeRect(gx, vy, gw, 26);
      const midX = gx + gw / 2;
      ctx.strokeStyle = p.axis;
      ctx.beginPath();
      ctx.moveTo(midX, vy);
      ctx.lineTo(midX, vy + 26);
      ctx.stroke();
      ctx.fillStyle = fwd ? p.ok : p.err;
      const barW = (dutySigned * gw) / 2;
      ctx.fillRect(barW >= 0 ? midX : midX + barW, vy + 2, Math.abs(barW), 22);

      shell.stats.innerHTML =
        `<span>Topology: <strong>${state.mode2Pwm ? '2-PWM' : '1-PWM Sign-Mag'}</strong></span>` +
        `<span>V_cmd: <strong>${vClamped.toFixed(1)} V</strong></span>` +
        `<span>Duty: <strong>${(Math.abs(dutySigned) * 100).toFixed(0)}%</strong></span>` +
        `<span>Direction: <strong style="color:${zero ? p.muted : (fwd ? p.ok : p.accent)}">${zero ? 'COAST/ZERO' : (fwd ? 'FORWARD' : 'REVERSE')}</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => false);
  }

  /* ==========================================================================
   * 15. Trapezoidal 6-Step Modulation (120 deg / 150 deg) (/theory/modulation/)
   * ======================================================================= */
  function mountTrapezoidal6Step(root) {
    const shell = createShell(
      root,
      'Trapezoidal Modulation: 120 deg 6-Step vs 150 deg Extended Commutation',
      'Compare 2-phase active + Hi-Z floating windows (120 deg) against 3-phase overlap transitions (150 deg)',
      370
    );

    const state = {
      playing: true,
      mode150: false,
      thetaDeg: 30,
      duty: 0.85,
    };

    let lc;
    const playBtn = addButton(
      shell.controls,
      'Pause',
      (btn) => {
        state.playing = !state.playing;
        btn.textContent = state.playing ? 'Pause' : 'Play';
        btn.classList.toggle('active', state.playing);
        lc.wake();
      },
      true
    );

    addButton(
      shell.controls,
      'Mode: 120 deg',
      (btn) => {
        state.mode150 = !state.mode150;
        btn.textContent = state.mode150 ? 'Mode: 150 deg' : 'Mode: 120 deg';
        btn.classList.toggle('active', state.mode150);
        lc.wake();
      },
      false
    );

    const sTheta = addSlider(
      shell.controls,
      'Angle theta_e',
      0,
      360,
      1,
      state.thetaDeg,
      (v) => `${v.toFixed(0)} deg`,
      (v) => {
        state.thetaDeg = v % 360;
        lc.wake();
      }
    );

    addSlider(
      shell.controls,
      'Duty / Amp',
      0.1,
      1.0,
      0.05,
      state.duty,
      (v) => `${(v * 100).toFixed(0)}%`,
      (v) => {
        state.duty = v;
        lc.wake();
      }
    );

    function evalPhase(degAngle, phaseOffsetDeg, is150, dutyAmp) {
      const a = (((degAngle - phaseOffsetDeg) % 360) + 360) % 360;
      const vHi = dutyAmp;
      const vLo = 0;
      if (!is150) {
        if (a < 120) return { s: 1, v: vHi };
        if (a < 180) return { s: 0, v: vHi * (1 - (a - 120) / 60) };
        if (a < 300) return { s: -1, v: vLo };
        return { s: 0, v: vHi * ((a - 300) / 60) };
      } else {
        const b = (a + 15) % 360;
        if (b < 150) return { s: 1, v: vHi };
        if (b < 180) return { s: 0, v: vHi * (1 - (b - 150) / 30) };
        if (b < 330) return { s: -1, v: vLo };
        return { s: 0, v: vHi * ((b - 330) / 30) };
      }
    }

    const SECTOR_LABELS = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'];

    function render(dt) {
      if (state.playing && dt > 0) {
        state.thetaDeg = (state.thetaDeg + dt * 95) % 360;
        sTheta.set(state.thetaDeg);
      }

      const phStates = [
        evalPhase(state.thetaDeg, 0, state.mode150, state.duty),
        evalPhase(state.thetaDeg, 120, state.mode150, state.duty),
        evalPhase(state.thetaDeg, 240, state.mode150, state.duty),
      ];
      const sectorIdx = Math.floor(state.thetaDeg / 60) % 6;

      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctxClear(ctx, w, h, p.bg);

      const pad = 10;
      const leftW = Math.max(250, Math.min(325, Math.floor(w * 0.42)));
      const rightX = leftW + pad * 1.5;
      const rightW = w - rightX - pad;

      drawPanelFrame(ctx, pad, pad, leftW - pad * 0.5, h - pad * 2, 'STATOR 6-SECTOR HEXAGON & PHASOR', p);
      const lInnerW = leftW - pad * 0.5;
      const cx = pad + lInnerW / 2;
      const cy = h * 0.48;
      const hexR = Math.min(lInnerW - 86, h - 125) * 0.48;

      const a0 = rad(sectorIdx * 60);
      const a1 = rad((sectorIdx + 1) * 60);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + hexR * Math.cos(a0), cy - hexR * Math.sin(a0));
      ctx.lineTo(cx + hexR * Math.cos(a1), cy - hexR * Math.sin(a1));
      ctx.closePath();
      ctx.fillStyle = p.sectorFill;
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = p.axis;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = rad(i * 60);
        const vx = cx + hexR * Math.cos(ang);
        const vy = cy - hexR * Math.sin(ang);
        if (i === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.stroke();

      for (let i = 0; i < 6; i++) {
        const ang = rad(i * 60);
        ctx.strokeStyle = p.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + hexR * Math.cos(ang), cy - hexR * Math.sin(ang));
        ctx.stroke();

        ctx.fillStyle = p.muted;
        ctx.font = '600 9px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          `${i * 60}`,
          cx + (hexR + 18) * Math.cos(ang),
          cy - (hexR + 15) * Math.sin(ang)
        );

        const midAng = ang + Math.PI / 6;
        ctx.fillStyle = i === sectorIdx ? p.accent : p.muted;
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.fillText(
          SECTOR_LABELS[i],
          cx + hexR * 0.62 * Math.cos(midAng),
          cy - hexR * 0.62 * Math.sin(midAng)
        );
      }
      ctx.restore();

      const thRad = rad(state.thetaDeg);
      const vecR = hexR * 0.86 * state.duty;
      drawArrow(ctx, cx, cy, cx + vecR * Math.cos(thRad), cy - vecR * Math.sin(thRad), p.text, 2.5, 8);
      ctx.beginPath();
      ctx.arc(cx + vecR * Math.cos(thRad), cy - vecR * Math.sin(thRad), 4, 0, TAU);
      ctx.fillStyle = p.accent;
      ctx.fill();

      const fmtBadge = (name, st) => (st.s === 1 ? `${name}+` : st.s === -1 ? `${name}-` : `${name}: Hi-Z`);
      const badgeStr = `${fmtBadge('A', phStates[0])}  /  ${fmtBadge('B', phStates[1])}  /  ${fmtBadge('C', phStates[2])}`;
      ctx.fillStyle = p.text;
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(badgeStr, cx, h - 38);

      const hizActive = phStates.some((x) => x.s === 0);
      ctx.fillStyle = hizActive ? p.accent : p.ok;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.fillText(
        hizActive ? '2-Phase Active + Hi-Z Floating' : '3-Phase Overlap Transition (150 deg)',
        cx,
        h - 22
      );

      drawPanelFrame(
        ctx,
        rightX,
        pad,
        rightW,
        h - pad * 2,
        `3-PHASE STATE WAVEFORMS (${state.mode150 ? '150 DEG MODE' : '120 DEG MODE'})`,
        p
      );
      const gx = rightX + 42;
      const gw = rightW - 56;
      const topPad = pad + 32;
      const availH = h - pad * 2 - 58;
      const rowH = availH / 3;
      const traceH = Math.max(38, rowH - 22);

      for (let s = 0; s <= 6; s++) {
        const sx = gx + (s / 6) * gw;
        ctx.strokeStyle = p.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx, topPad - 6);
        ctx.lineTo(sx, topPad + availH - 8);
        ctx.stroke();

        if (s < 6) {
          ctx.fillStyle = s === sectorIdx ? p.accent : p.muted;
          ctx.font = '700 9px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`S${s + 1}`, sx + gw / 12, topPad + availH + 6);
        }
      }

      const pCols = [p.a, p.b, p.c];
      const pNames = ['Ph A', 'Ph B', 'Ph C'];
      const N = 180;

      for (let ph = 0; ph < 3; ph++) {
        const y0 = topPad + ph * rowH;
        const yBot = y0 + traceH;
        const yMid = y0 + traceH / 2;

        ctx.strokeStyle = p.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(gx, y0);
        ctx.lineTo(gx + gw, y0);
        ctx.moveTo(gx, yBot);
        ctx.lineTo(gx + gw, yBot);
        ctx.stroke();

        for (let i = 0; i < N; i++) {
          const aMid = ((i + 0.5) / N) * 360;
          const st = evalPhase(aMid, ph * 120, state.mode150, state.duty);
          if (st.s === 0) {
            ctx.fillStyle = p.hizFill;
            ctx.fillRect(gx + (i / N) * gw, y0, gw / N + 0.7, traceH);
          }
        }

        for (let i = 0; i < N; i++) {
          const a1 = (i / N) * 360;
          const a2 = ((i + 1) / N) * 360;
          const st1 = evalPhase(a1 + 0.15, ph * 120, state.mode150, state.duty);
          const st2 = evalPhase(a2 - 0.15, ph * 120, state.mode150, state.duty);
          const x1 = gx + (i / N) * gw;
          const x2 = gx + ((i + 1) / N) * gw;
          const py1 = yBot - st1.v * traceH;
          const py2 = yBot - st2.v * traceH;

          ctx.save();
          if (st1.s === 0) {
            ctx.setLineDash([3, 2]);
            ctx.strokeStyle = p.muted;
            ctx.lineWidth = 1.6;
          } else {
            ctx.strokeStyle = pCols[ph];
            ctx.lineWidth = 2.2;
          }
          ctx.beginPath();
          ctx.moveTo(x1, py1);
          ctx.lineTo(x2, py2);
          ctx.stroke();
          ctx.restore();
        }

        ctx.fillStyle = pCols[ph];
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(pNames[ph], gx - 8, yMid);
      }

      const curX = gx + (state.thetaDeg / 360) * gw;
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(curX, topPad - 6);
      ctx.lineTo(curX, topPad + availH - 8);
      ctx.stroke();

      const stateText = (st) => (st.s === 1 ? 'HIGH' : st.s === -1 ? 'LOW' : 'Hi-Z');
      const stateCol = (st) => (st.s === 1 ? p.a : st.s === -1 ? p.c : p.muted);

      shell.stats.innerHTML =
        `<span>Sector: <strong>${sectorIdx + 1} / 6</strong></span>` +
        `<span>theta_e: <strong>${state.thetaDeg.toFixed(0)} deg</strong></span>` +
        `<span>Phase A: <strong style="color:${stateCol(phStates[0])}">${stateText(phStates[0])}</strong></span>` +
        `<span>Phase B: <strong style="color:${stateCol(phStates[1])}">${stateText(phStates[1])}</strong></span>` +
        `<span>Phase C: <strong style="color:${stateCol(phStates[2])}">${stateText(phStates[2])}</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => state.playing);
  }

  /* ==========================================================================
   * 16. Pole Pairs & Electrical vs Mechanical Angle (/theory/foc_principles/)
   * ======================================================================= */
  function mountPolePairsAngle(root) {
    const shell = createShell(
      root,
      'Electrical vs. Mechanical Angle - theta_e = wrap2pi(PP * theta_m - theta_offset)',
      'Drag the rotor dial to rotate theta_m or tune pole pairs (PP) and zero-alignment offset',
      380
    );

    const state = {
      playing: true,
      pp: 7,
      thetaM: rad(30),
      offset: rad(0),
      dragging: false,
      dialMeta: { cx: 150, cy: 190, rOut: 100 },
    };

    let lc;
    const playBtn = addButton(
      shell.controls,
      'Pause',
      (btn) => {
        state.playing = !state.playing;
        btn.textContent = state.playing ? 'Pause' : 'Play';
        btn.classList.toggle('active', state.playing);
        lc.wake();
      },
      true
    );

    addSlider(
      shell.controls,
      'PP',
      1,
      14,
      1,
      state.pp,
      (v) => `${v}`,
      (v) => {
        state.pp = Math.round(v);
        lc.wake();
      }
    );

    const sThetaM = addSlider(
      shell.controls,
      'theta_m',
      0,
      360,
      1,
      30,
      (v) => `${v.toFixed(0)} deg`,
      (v) => {
        state.thetaM = wrap2Pi(rad(v));
        lc.wake();
      }
    );

    addSlider(
      shell.controls,
      'offset',
      0,
      360,
      1,
      0,
      (v) => `${v.toFixed(0)} deg`,
      (v) => {
        state.offset = wrap2Pi(rad(v));
        lc.wake();
      }
    );

    function hitDial(e) {
      const rect = shell.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const { cx, cy, rOut } = state.dialMeta;
      return { x, y, dist: Math.hypot(x - cx, y - cy), rOut };
    }

    function updateDialFromPointer(e) {
      const { x, y } = hitDial(e);
      const { cx, cy } = state.dialMeta;
      state.thetaM = wrap2Pi(Math.atan2(-(y - cy), x - cx));
      sThetaM.set(deg(state.thetaM));
      lc.wake();
    }

    shell.canvas.addEventListener('pointerdown', (e) => {
      const hit = hitDial(e);
      if (hit.dist <= hit.rOut + 26) {
        state.dragging = true;
        state.playing = false;
        playBtn.textContent = 'Play';
        playBtn.classList.remove('active');
        shell.canvas.style.cursor = 'grabbing';
        shell.canvas.setPointerCapture(e.pointerId);
        updateDialFromPointer(e);
      }
    });

    shell.canvas.addEventListener('pointermove', (e) => {
      if (state.dragging) {
        updateDialFromPointer(e);
        return;
      }
      const hit = hitDial(e);
      shell.canvas.style.cursor = hit.dist <= hit.rOut + 26 ? 'grab' : 'default';
    });

    shell.canvas.addEventListener('pointerup', () => {
      if (state.dragging) {
        state.dragging = false;
        shell.canvas.style.cursor = 'default';
      }
    });

    shell.canvas.addEventListener('pointercancel', () => {
      state.dragging = false;
      shell.canvas.style.cursor = 'default';
    });

    function render(dt) {
      if (state.playing && !state.dragging && dt > 0) {
        state.thetaM = wrap2Pi(state.thetaM + dt * 0.42);
        sThetaM.set(deg(state.thetaM));
      }

      const thetaE = wrap2Pi(state.pp * state.thetaM - state.offset);
      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctxClear(ctx, w, h, p.bg);

      const pad = 10;
      const leftW = Math.max(255, Math.min(345, Math.floor(w * 0.44)));
      const rightX = leftW + pad * 1.5;
      const rightW = w - rightX - pad;

      const lPanelW = leftW - pad * 0.5;
      drawPanelFrame(
        ctx,
        pad,
        pad,
        lPanelW,
        h - pad * 2,
        `MECHANICAL ROTOR (${state.pp * 2} POLES - DRAG TO ROTATE)`,
        p
      );

      const cx = pad + lPanelW / 2;
      const cy = h * 0.51;
      const rOut = Math.min(lPanelW - 84, h - 110) * 0.47;
      const rHub = rOut * 0.56;
      state.dialMeta = { cx, cy, rOut };

      ctx.strokeStyle = p.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, rOut + 10, 0, TAU);
      ctx.stroke();

      if (state.thetaM > 1e-3) {
        ctx.save();
        ctx.strokeStyle = p.cyan + '66';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, rOut + 10, 0, -state.thetaM, true);
        ctx.stroke();
        ctx.restore();
      }

      const numPoles = state.pp * 2;
      const poleSpan = TAU / numPoles;
      const magAngle0 = state.thetaM - state.offset / state.pp;

      for (let i = 0; i < numPoles; i++) {
        const aCenter = magAngle0 + i * poleSpan;
        const aStart = -(aCenter - poleSpan * 0.5);
        const aEnd = -(aCenter + poleSpan * 0.5);
        const isNorth = i % 2 === 0;
        const col = isNorth ? p.a : p.c;

        ctx.beginPath();
        ctx.arc(cx, cy, rOut, aStart, aEnd, true);
        ctx.arc(cx, cy, rHub, aEnd, aStart, false);
        ctx.closePath();
        ctx.fillStyle = isNorth ? p.errFill : p.blueFill;
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        const rMid = (rOut + rHub) * 0.5;
        const lx = cx + rMid * Math.cos(aCenter);
        const ly = cy - rMid * Math.sin(aCenter);
        ctx.fillStyle = col;
        ctx.font = `700 ${state.pp <= 8 ? 10 : state.pp <= 11 ? 8 : 7}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isNorth ? 'N' : 'S', lx, ly);
      }

      ctx.beginPath();
      ctx.arc(cx, cy, rHub, 0, TAU);
      ctx.fillStyle = p.panel;
      ctx.fill();
      ctx.strokeStyle = p.border;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.strokeStyle = p.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - rHub + 4, cy);
      ctx.lineTo(cx + rHub - 4, cy);
      ctx.moveTo(cx, cy - rHub + 4);
      ctx.lineTo(cx, cy + rHub - 4);
      ctx.stroke();

      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.moveTo(cx + rOut + 14, cy - 5);
      ctx.lineTo(cx + rOut + 14, cy + 5);
      ctx.lineTo(cx + rOut + 4, cy);
      ctx.closePath();
      ctx.fill();
      ctx.font = '700 9px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('0', cx + rOut + 18, cy);

      const ptrTipX = cx + (rOut - 4) * Math.cos(state.thetaM);
      const ptrTipY = cy - (rOut - 4) * Math.sin(state.thetaM);
      drawArrow(ctx, cx, cy, ptrTipX, ptrTipY, p.text, 2.5, 8);

      const knobX = cx + (rOut + 10) * Math.cos(state.thetaM);
      const knobY = cy - (rOut + 10) * Math.sin(state.thetaM);
      ctx.beginPath();
      ctx.arc(knobX, knobY, 5.5, 0, TAU);
      ctx.fillStyle = p.cyan;
      ctx.fill();
      ctx.strokeStyle = p.panel;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, TAU);
      ctx.fillStyle = p.text;
      ctx.fill();

      ctx.fillStyle = p.muted;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `theta_m = ${deg(state.thetaM).toFixed(1)} deg (${state.thetaM.toFixed(2)} rad)`,
        cx,
        h - 24
      );

      const topH = Math.floor((h - pad * 3) * 0.46);
      drawPanelFrame(
        ctx,
        rightX,
        pad,
        rightW,
        topH,
        `ELECTRICAL PHASOR theta_e (${state.pp}x SPEED) & LIVE EQUATION`,
        p
      );

      const eR = Math.min(topH * 0.34, rightW * 0.17, 54);
      const eCx = rightX + eR + 30;
      const eCy = pad + topH * 0.56;

      ctx.strokeStyle = p.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(eCx - eR - 6, eCy);
      ctx.lineTo(eCx + eR + 6, eCy);
      ctx.moveTo(eCx, eCy - eR - 6);
      ctx.lineTo(eCx, eCy + eR + 6);
      ctx.stroke();

      ctx.strokeStyle = p.axis;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(eCx, eCy, eR, 0, TAU);
      ctx.stroke();

      if (thetaE > 1e-3) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(eCx, eCy);
        ctx.arc(eCx, eCy, eR, 0, -thetaE, true);
        ctx.closePath();
        ctx.fillStyle = p.sectorFill;
        ctx.fill();

        ctx.strokeStyle = p.accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(eCx, eCy, eR * 0.65, 0, -thetaE, true);
        ctx.stroke();
        ctx.restore();
      }

      const eTipX = eCx + eR * Math.cos(thetaE);
      const eTipY = eCy - eR * Math.sin(thetaE);
      drawArrow(ctx, eCx, eCy, eTipX, eTipY, p.accent, 2.5, 7);
      ctx.beginPath();
      ctx.arc(eTipX, eTipY, 3.8, 0, TAU);
      ctx.fillStyle = p.accent;
      ctx.fill();

      ctx.fillStyle = p.muted;
      ctx.font = '600 9px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('0', eCx + eR + 6, eCy);
      ctx.textAlign = 'center';
      ctx.fillText('pi/2', eCx, eCy - eR - 9);
      ctx.textAlign = 'right';
      ctx.fillText('pi', eCx - eR - 6, eCy);

      const eqX = eCx + eR + 28;
      const eqY = pad + 34;
      const rawElec = state.pp * state.thetaM - state.offset;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';

      ctx.fillStyle = p.muted;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.fillText('barefoc::math::normalize_angle', eqX, eqY);

      ctx.fillStyle = p.text;
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.fillText(
        `theta_m = ${state.thetaM.toFixed(3)} rad (${deg(state.thetaM).toFixed(1)} deg)`,
        eqX,
        eqY + 20
      );

      ctx.fillStyle = p.muted;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.fillText(
        `theta_offset = ${state.offset.toFixed(3)} rad (${deg(state.offset).toFixed(0)} deg)`,
        eqX,
        eqY + 39
      );

      ctx.fillText(
        `PP*theta_m - theta_off = ${rawElec.toFixed(2)} rad`,
        eqX,
        eqY + 57
      );

      ctx.fillStyle = p.accent;
      ctx.font = '700 12px ui-monospace, monospace';
      ctx.fillText(
        `theta_e = ${thetaE.toFixed(3)} rad (${deg(thetaE).toFixed(1)} deg)`,
        eqX,
        eqY + 78
      );

      const botY = pad * 2 + topH;
      const botH = h - botY - pad;
      drawPanelFrame(ctx, rightX, botY, rightW, botH, 'SAWTOOTH WRAP: theta_e [0, 2pi) vs theta_m [0, 2pi)', p);

      const gx = rightX + 38;
      const gy = botY + 26;
      const gw = rightW - 52;
      const gh = botH - 48;
      const mapX = (m) => gx + (m / TAU) * gw;
      const mapY = (e) => gy + gh * (1 - e / TAU);

      [
        { val: 0, lbl: '0' },
        { val: Math.PI, lbl: 'pi' },
        { val: TAU, lbl: '2pi' },
      ].forEach((t) => {
        const y = mapY(t.val);
        ctx.strokeStyle = t.val === 0 ? p.axis : p.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx + gw, y);
        ctx.stroke();

        ctx.fillStyle = p.muted;
        ctx.font = '9px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(t.lbl, gx - 6, y);
      });

      [
        { val: 0, lbl: '0' },
        { val: Math.PI * 0.5, lbl: 'pi/2' },
        { val: Math.PI, lbl: 'pi' },
        { val: Math.PI * 1.5, lbl: '3pi/2' },
        { val: TAU, lbl: '2pi' },
      ].forEach((t) => {
        const x = mapX(t.val);
        ctx.strokeStyle = t.val === 0 ? p.axis : p.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.lineTo(x, gy + gh);
        ctx.stroke();

        ctx.fillStyle = p.muted;
        ctx.font = '9px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(t.lbl, x, gy + gh + 5);
      });

      const pp = state.pp;
      const off = state.offset;
      const kMin = Math.floor(-off / TAU);
      const kMax = Math.floor((pp * TAU - off) / TAU);

      ctx.strokeStyle = p.cyan;
      ctx.lineWidth = 2;
      for (let k = kMin; k <= kMax; k++) {
        const m0 = Math.max(0, (off + k * TAU) / pp);
        const m1 = Math.min(TAU, (off + (k + 1) * TAU) / pp);
        if (m1 <= m0 + 1e-6) continue;

        const e0 = clamp(pp * m0 - off - k * TAU, 0, TAU);
        const e1 = clamp(pp * m1 - off - k * TAU, 0, TAU);

        ctx.beginPath();
        ctx.moveTo(mapX(m0), mapY(e0));
        ctx.lineTo(mapX(m1), mapY(e1));
        ctx.stroke();

        if (pp <= 6 && m1 < TAU - 1e-4) {
          const wx = mapX(m1);
          ctx.beginPath();
          ctx.arc(wx, mapY(TAU), 2.5, 0, TAU);
          ctx.fillStyle = p.panel;
          ctx.fill();
          ctx.strokeStyle = p.cyan;
          ctx.lineWidth = 1.4;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(wx, mapY(0), 2.5, 0, TAU);
          ctx.fillStyle = p.cyan;
          ctx.fill();
          ctx.lineWidth = 2;
        }
      }

      const curX = mapX(state.thetaM);
      const curY = mapY(thetaE);
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(curX, gy);
      ctx.lineTo(curX, gy + gh);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(curX, curY, 5, 0, TAU);
      ctx.fillStyle = p.accent;
      ctx.fill();
      ctx.strokeStyle = p.panel;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      shell.stats.innerHTML =
        `<span>Pole Pairs (PP): <strong>${state.pp} (${state.pp * 2} poles)</strong></span>` +
        `<span>theta_m: <strong>${state.thetaM.toFixed(3)} rad</strong></span>` +
        `<span>offset: <strong>${state.offset.toFixed(3)} rad</strong></span>` +
        `<span>theta_e: <strong style="color:${p.accent}">${thetaE.toFixed(3)} rad</strong></span>` +
        `<span>Elec Cycles / Rev: <strong style="color:${p.cyan}">${state.pp}x</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => state.playing);
  }

  /* ==========================================================================
   * 17. Discrete LowPassFilter Bode & Step Response (/theory/control_loops/)
   * ======================================================================= */
  function mountLpfBode(root) {
    const shell = createShell(
      root,
      'Discrete Low-Pass Filter: Bode Magnitude & Time-Domain Response',
      'y[k] = alpha*u[k] + (1 - alpha)*y[k-1],  alpha = dt / (Tf + dt)  |  Noise rejection vs phase lag',
      370
    );

    const state = {
      tfMs: 10.0,
      loopRateKhz: 10,
      signal: 'step',
      noiseAmp: 0.35,
    };

    function makePrng(seed) {
      let a = seed >>> 0;
      return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    let lc;
    addSlider(
      shell.controls,
      'Tf',
      0.5,
      50.0,
      0.5,
      state.tfMs,
      (v) => `${v.toFixed(1)} ms`,
      (v) => {
        state.tfMs = v;
        lc.wake();
      }
    );

    const rateBtns = {};
    const syncRates = () => {
      Object.entries(rateBtns).forEach(([k, b]) => b.classList.toggle('active', Number(k) === state.loopRateKhz));
    };
    [1, 10, 20].forEach((khz) => {
      rateBtns[khz] = addButton(
        shell.controls,
        `${khz} kHz`,
        () => {
          state.loopRateKhz = khz;
          syncRates();
          lc.wake();
        },
        khz === state.loopRateKhz
      );
    });

    addButton(
      shell.controls,
      'Signal: Step + Noise',
      (btn) => {
        state.signal = state.signal === 'step' ? 'sweep' : 'step';
        btn.textContent = state.signal === 'step' ? 'Signal: Step + Noise' : 'Signal: Sine Sweep';
        btn.classList.toggle('active', state.signal === 'sweep');
        lc.wake();
      },
      false
    );

    addSlider(
      shell.controls,
      'Noise',
      0.0,
      1.0,
      0.05,
      state.noiseAmp,
      (v) => `${(v * 100).toFixed(0)}%`,
      (v) => {
        state.noiseAmp = v;
        lc.wake();
      }
    );

    function bodeDb(fHz, alpha, dt) {
      const omega = TAU * fHz * dt;
      const a1 = 1 - alpha;
      const re = 1 - a1 * Math.cos(omega);
      const im = a1 * Math.sin(omega);
      const mag = alpha / Math.hypot(re, im);
      return 20 * Math.log10(Math.max(1e-6, mag));
    }

    function render() {
      const tf = state.tfMs / 1000;
      const fs = state.loopRateKhz * 1000;
      const dt = 1 / fs;
      const alpha = dt / (tf + dt);
      const fc = 1 / (TAU * tf);
      const fNyq = fs / 2;
      const atten100 = bodeDb(100, alpha, dt);

      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctxClear(ctx, w, h, p.bg);

      const pad = 10;
      const leftW = Math.floor((w - pad * 3) * 0.48);
      const rightX = leftW + pad * 2;
      const rightW = w - rightX - pad;

      drawPanelFrame(ctx, pad, pad, leftW, h - pad * 2, 'BODE MAGNITUDE (1 Hz - 2 kHz, -20 dB/DEC)', p);
      const gx1 = pad + 42;
      const gy1 = pad + 30;
      const gw1 = leftW - 56;
      const gh1 = h - pad * 2 - 64;

      const fMin = 1;
      const fMax = 2000;
      const logMin = Math.log10(fMin);
      const logMax = Math.log10(fMax);
      const mapLogX = (f) => gx1 + ((Math.log10(clamp(f, fMin, fMax)) - logMin) / (logMax - logMin)) * gw1;
      const dbMin = -45;
      const dbMax = 5;
      const mapDbY = (db) => gy1 + gh1 * (1 - (clamp(db, dbMin, dbMax) - dbMin) / (dbMax - dbMin));

      [0, -3, -10, -20, -30, -40].forEach((db) => {
        const y = mapDbY(db);
        ctx.save();
        if (db === -3) {
          ctx.setLineDash([4, 3]);
          ctx.strokeStyle = p.ok;
        } else {
          ctx.strokeStyle = db === 0 ? p.axis : p.grid;
        }
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(gx1, y);
        ctx.lineTo(gx1 + gw1, y);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = db === -3 ? p.ok : p.muted;
        ctx.font = '9px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${db}`, gx1 - 6, y);
      });

      [1, 10, 100, 1000, 2000].forEach((f) => {
        const x = mapLogX(f);
        ctx.strokeStyle = p.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, gy1);
        ctx.lineTo(x, gy1 + gh1);
        ctx.stroke();
        ctx.fillStyle = p.muted;
        ctx.font = '9px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(f >= 1000 ? `${f / 1000}k` : `${f}`, x, gy1 + gh1 + 12);
      });

      if (fNyq < fMax) {
        const xNyq = mapLogX(fNyq);
        ctx.fillStyle = p.hizFill;
        ctx.fillRect(xNyq, gy1, gx1 + gw1 - xNyq, gh1);
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = p.warn;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(xNyq, gy1);
        ctx.lineTo(xNyq, gy1 + gh1);
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = p.warn;
        ctx.font = '700 9px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`Nyquist (${fNyq}Hz)`, gx1 + gw1 - 4, gy1 + 12);
      }

      ctx.save();
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = p.muted;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const f = Math.pow(10, logMin + (i / 140) * (logMax - logMin));
        const dbCont = -10 * Math.log10(1 + (f / fc) * (f / fc));
        const x = mapLogX(f);
        const y = mapDbY(dbCont);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();

      const plotMaxF = Math.min(fMax, fNyq);
      ctx.strokeStyle = p.cyan;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let i = 0; i <= 160; i++) {
        const f = Math.pow(10, logMin + (i / 160) * (Math.log10(plotMaxF) - logMin));
        const x = mapLogX(f);
        const y = mapDbY(bodeDb(f, alpha, dt));
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      if (fc >= fMin && fc <= plotMaxF) {
        const xFc = mapLogX(fc);
        const yFc = mapDbY(bodeDb(fc, alpha, dt));
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = p.ok;
        ctx.beginPath();
        ctx.moveTo(xFc, gy1);
        ctx.lineTo(xFc, gy1 + gh1);
        ctx.stroke();
        ctx.restore();

        ctx.beginPath();
        ctx.arc(xFc, yFc, 4.5, 0, TAU);
        ctx.fillStyle = p.ok;
        ctx.fill();
        ctx.fillStyle = p.ok;
        ctx.font = '700 9px ui-monospace, monospace';
        ctx.textAlign = xFc > gx1 + gw1 - 80 ? 'right' : 'left';
        ctx.fillText(`fc=${fc.toFixed(1)}Hz`, xFc + (xFc > gx1 + gw1 - 80 ? -6 : 6), gy1 + 24);
      }

      const x100 = mapLogX(100);
      const y100 = mapDbY(atten100);
      ctx.beginPath();
      ctx.arc(x100, y100, 4, 0, TAU);
      ctx.fillStyle = p.accent;
      ctx.fill();

      ctx.fillStyle = p.muted;
      ctx.font = '9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('Frequency (Hz) - Solid: Discrete | Dashed: Continuous', gx1 + gw1 / 2, gy1 + gh1 + 26);

      const rTitle =
        state.signal === 'step'
          ? 'TIME DOMAIN: STEP + ENCODER JITTER u[k] vs LPF y[k]'
          : 'TIME DOMAIN: SINE SWEEP (2-90 Hz) u[k] vs LPF y[k]';
      drawPanelFrame(ctx, rightX, pad, rightW, h - pad * 2, rTitle, p);

      const gx2 = rightX + 38;
      const gy2 = pad + 30;
      const gw2 = rightW - 50;
      const gh2 = h - pad * 2 - 64;

      const yMin2 = state.signal === 'step' ? -0.45 : -1.45;
      const yMax2 = state.signal === 'step' ? 1.55 : 1.45;
      const mapY2 = (v) => gy2 + gh2 * (1 - (clamp(v, yMin2, yMax2) - yMin2) / (yMax2 - yMin2));

      const yTicks = state.signal === 'step' ? [0, 0.5, 1.0] : [-1, 0, 1];
      yTicks.forEach((val) => {
        const y = mapY2(val);
        ctx.strokeStyle = val === 0 ? p.axis : p.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(gx2, y);
        ctx.lineTo(gx2 + gw2, y);
        ctx.stroke();
        ctx.fillStyle = p.muted;
        ctx.font = '9px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(val.toFixed(1), gx2 - 6, y);
      });

      const tSpan = state.signal === 'step' ? 0.25 : 0.35;
      const totalN = Math.max(80, Math.round(tSpan * fs));
      const stride = Math.max(1, Math.floor(totalN / 380));
      const rand = makePrng(0x2026f0c1);

      let yVal = 0;
      let heldNoise = 0;
      const noiseHoldTicks = Math.max(1, Math.round(fs / 500));

      const ptsRef = [];
      const ptsRaw = [];
      const ptsOut = [];

      for (let k = 0; k <= totalN; k++) {
        const t = k * dt;
        let uClean;
        if (state.signal === 'step') {
          uClean = t >= 0.03 ? 1.0 : 0.0;
        } else {
          const f0 = 2;
          const f1 = 90;
          const phi = TAU * (f0 * t + 0.5 * ((f1 - f0) / tSpan) * t * t);
          uClean = Math.sin(phi);
        }

        if (k % noiseHoldTicks === 0) {
          heldNoise = (rand() * 2 - 1) * state.noiseAmp;
        }
        const uRaw = uClean + heldNoise;
        yVal = alpha * uRaw + (1 - alpha) * yVal;

        if (k % stride === 0) {
          const x = gx2 + (k / totalN) * gw2;
          ptsRef.push([x, mapY2(uClean)]);
          ptsRaw.push([x, mapY2(uRaw)]);
          ptsOut.push([x, mapY2(yVal)]);
        }
      }

      ctx.strokeStyle = p.muted + '77';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ptsRaw.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
      ctx.stroke();

      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = p.c;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ptsRef.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ptsOut.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
      ctx.stroke();

      ctx.fillStyle = p.muted;
      ctx.font = '9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      [0, 0.25, 0.5, 0.75, 1.0].forEach((f) => {
        ctx.fillText(`${(f * tSpan * 1000).toFixed(0)}ms`, gx2 + f * gw2, gy2 + gh2 + 12);
      });
      ctx.fillText('Grey: Raw u[k]  |  Dashed: Clean  |  Orange: LPF y[k]', gx2 + gw2 / 2, gy2 + gh2 + 26);

      const dtUs = dt * 1e6;
      shell.stats.innerHTML =
        `<span>Tf: <strong>${state.tfMs.toFixed(1)} ms</strong></span>` +
        `<span>dt: <strong>${dtUs.toFixed(0)} us (${state.loopRateKhz} kHz)</strong></span>` +
        `<span>alpha: <strong>${alpha.toFixed(4)}</strong></span>` +
        `<span>Cutoff fc: <strong style="color:${p.ok}">${fc.toFixed(2)} Hz</strong></span>` +
        `<span>Attenuation @ 100 Hz: <strong style="color:${p.accent}">${atten100.toFixed(1)} dB</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => false);
  }

  /* ==========================================================================
   * 1. bldc_3pwm_vs_6pwm (docs/drivers/bldc_drivers.md)
   * ======================================================================= */
  function mountBldc3PwmVs6Pwm(root) {
    const shell = createShell(
      root,
      '3-Phase 6-FET Inverter Bridge: 3-PWM (INH + EN) vs 6-PWM (Complementary)',
      'Toggle 3-PWM / 6-PWM topology, SVPWM / SinePWM modulation, and EN coast state',
      380
    );

    const state = {
      playing: true,
      mode6Pwm: true,    // false = 3-PWM (INH + EN), true = 6-PWM (Complementary)
      svpwm: true,       // true = SVPWM, false = SinePWM
      enActive: true,    // in 3-PWM mode, EN=0 puts all 3 half-bridges into Hi-Z coast
      theta: 0.4,
      flow: 0,
    };

    let lc;
    addButton(
      shell.controls,
      'Pause',
      (btn) => {
        state.playing = !state.playing;
        btn.textContent = state.playing ? 'Pause' : 'Play';
        btn.classList.toggle('active', state.playing);
        lc.wake();
      },
      true
    );

    addButton(
      shell.controls,
      'Topology: 6-PWM (Complementary)',
      (btn) => {
        state.mode6Pwm = !state.mode6Pwm;
        btn.textContent = state.mode6Pwm ? 'Topology: 6-PWM (Complementary)' : 'Topology: 3-PWM (INH + EN)';
        btn.classList.toggle('active', state.mode6Pwm);
        lc.wake();
      },
      true
    );

    addButton(
      shell.controls,
      'Mod: SVPWM',
      (btn) => {
        state.svpwm = !state.svpwm;
        btn.textContent = state.svpwm ? 'Mod: SVPWM' : 'Mod: SinePWM';
        btn.classList.toggle('active', state.svpwm);
        lc.wake();
      },
      true
    );

    addButton(
      shell.controls,
      'EN_A/B/C: HIGH',
      (btn) => {
        state.enActive = !state.enActive;
        btn.textContent = state.enActive ? 'EN_A/B/C: HIGH' : 'EN_A/B/C: LOW (Hi-Z)';
        btn.classList.toggle('active', !state.enActive);
        lc.wake();
      },
      false
    );

    function calcPhaseDuties(th, isSvpwm) {
      const amp = isSvpwm ? 1 / SQRT3 : 0.5;
      const va = amp * Math.cos(th);
      const vb = amp * Math.sin(th);
      const a = va;
      const b = -0.5 * va + (SQRT3 * 0.5) * vb;
      const c = -0.5 * va - (SQRT3 * 0.5) * vb;
      if (isSvpwm) {
        const vOff = -0.5 * (Math.min(a, b, c) + Math.max(a, b, c));
        return [clamp(a + vOff + 0.5, 0, 1), clamp(b + vOff + 0.5, 0, 1), clamp(c + vOff + 0.5, 0, 1)];
      }
      return [clamp(a + 0.5, 0, 1), clamp(b + 0.5, 0, 1), clamp(c + 0.5, 0, 1)];
    }

    function calcPhaseCurrents(th) {
      return [Math.cos(th), Math.cos(th - TAU / 3), Math.cos(th + TAU / 3)];
    }

    const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

    function render(dt) {
      if (state.playing && dt > 0) {
        state.theta = wrap2Pi(state.theta + dt * 0.95);
        state.flow = (state.flow + dt * 0.75) % 1;
      }

      const duties = calcPhaseDuties(state.theta, state.svpwm);
      const currents = state.enActive ? calcPhaseCurrents(state.theta) : [0, 0, 0];
      const sectorIdx = Math.floor(state.theta / (Math.PI / 3)) % 6;

      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const pad = 10;
      const leftW = Math.max(295, Math.min(410, Math.floor(w * 0.54)));
      const rightX = leftW + pad * 1.5;
      const rightW = w - rightX - pad;

      // Left Panel: 6-FET Inverter Bridge + Star Motor
      const lTitle = state.mode6Pwm
        ? '6-FET BRIDGE — 6-PWM (INH + INL + DEAD-TIME)'
        : '6-FET BRIDGE — 3-PWM (PWM + ENx COAST)';
      drawPanelFrame(ctx, pad, pad, leftW - pad * 0.5, h - pad * 2, lTitle, p);

      const lInnerW = leftW - pad * 0.5;
      const topRailY = pad + 42;
      const midNodeY = pad + 128;
      const botRailY = pad + 214;
      const legStartX = pad + 46;
      const legSpan = Math.min(185, lInnerW - 140);
      const legXs = [legStartX, legStartX + legSpan * 0.5, legStartX + legSpan];
      const phCols = [p.a, p.b, p.c];
      const phNames = ['A', 'B', 'C'];

      // Vbus & GND rails
      ctx.strokeStyle = p.a;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(legXs[0] - 18, topRailY);
      ctx.lineTo(legXs[2] + 24, topRailY);
      ctx.stroke();

      ctx.strokeStyle = p.muted;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(legXs[0] - 18, botRailY);
      ctx.lineTo(legXs[2] + 24, botRailY);
      ctx.stroke();

      ctx.font = '700 9px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = p.a;
      ctx.fillText('+VBUS', legXs[2] + 28, topRailY + 3);
      ctx.fillStyle = p.muted;
      ctx.fillText('GND', legXs[2] + 28, botRailY + 3);

      // Draw 3 Half-Bridge Legs (AH/AL, BH/BL, CH/CL)
      legXs.forEach((lx, i) => {
        const d = duties[i];
        const col = phCols[i];
        const hsDom = state.enActive && d >= 0.5;
        const lsDom = state.enActive && d < 0.5;

        // Vertical bus wire
        ctx.strokeStyle = p.border;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(lx, topRailY);
        ctx.lineTo(lx, botRailY);
        ctx.stroke();

        // High-side MOSFET box
        const drawFet = (fy, lbl, on, dutyVal) => {
          ctx.fillStyle = !state.enActive ? p.panel : on ? col + '36' : p.panel;
          ctx.strokeStyle = !state.enActive ? p.muted : on ? col : p.border;
          ctx.lineWidth = on ? 2 : 1.3;
          ctx.fillRect(lx - 20, fy - 14, 40, 28);
          ctx.strokeRect(lx - 20, fy - 14, 40, 28);

          ctx.fillStyle = !state.enActive ? p.muted : p.text;
          ctx.font = '700 9px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(lbl, lx, fy - 4);
          ctx.fillStyle = !state.enActive ? p.err : on ? col : p.muted;
          ctx.font = '600 8px ui-monospace, monospace';
          ctx.fillText(!state.enActive ? 'Hi-Z' : `${(dutyVal * 100).toFixed(0)}%`, lx, fy + 7);
        };

        drawFet((topRailY + midNodeY) / 2, `${phNames[i]}H`, hsDom, d);
        drawFet((midNodeY + botRailY) / 2, `${phNames[i]}L`, lsDom, 1 - d);

        // Input Gate Signal Label underneath leg
        ctx.font = '700 8px ui-monospace, monospace';
        ctx.textAlign = 'center';
        if (state.mode6Pwm) {
          ctx.fillStyle = col;
          ctx.fillText(`INH/L_${phNames[i]}`, lx, botRailY + 14);
          ctx.fillStyle = p.muted;
          ctx.fillText('+DeadTime', lx, botRailY + 24);
        } else {
          ctx.fillStyle = col;
          ctx.fillText(`PWM_${phNames[i]}`, lx, botRailY + 14);
          ctx.fillStyle = state.enActive ? p.ok : p.err;
          ctx.fillText(`EN_${phNames[i]}=${state.enActive ? 1 : 0}`, lx, botRailY + 24);
        }

        // Phase output dot
        ctx.beginPath();
        ctx.arc(lx, midNodeY, 4, 0, TAU);
        ctx.fillStyle = state.enActive ? col : p.muted;
        ctx.fill();
      });

      // Star-connected 3-phase motor at bottom of Left Panel
      const starCx = pad + lInnerW * 0.52;
      const starCy = h - 62;
      const armR = 36;
      const starTerms = [
        [starCx - armR * 1.5, starCy - 14],
        [starCx, starCy - 24],
        [starCx + armR * 1.5, starCy - 14],
      ];

      // Connect legs to star coils & animate current flow arrows
      starTerms.forEach((pt, i) => {
        const col = phCols[i];
        const cur = currents[i];
        ctx.strokeStyle = state.enActive ? col : p.muted;
        ctx.lineWidth = state.enActive ? 2.4 : 1.4;
        ctx.beginPath();
        ctx.moveTo(pt[0], pt[1]);
        ctx.lineTo(starCx, starCy + 14);
        ctx.stroke();

        // Phase label
        ctx.fillStyle = col;
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(phNames[i], pt[0], pt[1] - 11);

        if (state.enActive && Math.abs(cur) > 0.08) {
          const from = cur > 0 ? pt : [starCx, starCy + 14];
          const to = cur > 0 ? [starCx, starCy + 14] : pt;
          drawFlowArrows(ctx, [from, to], state.flow, cur > 0 ? p.accent : p.cyan, 22);
        }
      });

      // Neutral node dot
      ctx.beginPath();
      ctx.arc(starCx, starCy + 14, 5, 0, TAU);
      ctx.fillStyle = p.panel;
      ctx.fill();
      ctx.strokeStyle = p.text;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = p.muted;
      ctx.font = '600 9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        state.enActive ? 'STAR MOTOR COILS (ORANGE: +I INTO STAR, CYAN: -I OUT)' : 'ALL PHASES FLOATING (Hi-Z COAST)',
        pad + lInnerW / 2,
        h - 22
      );

      // Right Top: Live Duty Bars (TA, TB, TC)
      const topH = Math.floor((h - pad * 3) * 0.42);
      drawPanelFrame(ctx, rightX, pad, rightW, topH, 'LIVE PHASE DUTY CYCLES (TA, TB, TC)', p);
      const bx = rightX + 36;
      const bw = rightW - 84;
      const rStep = (topH - 34) / 3;

      for (let i = 0; i < 3; i++) {
        const y0 = pad + 26 + i * rStep;
        const bh = Math.max(12, rStep - 12);
        ctx.fillStyle = phCols[i];
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(`T${phNames[i]}`, bx - 8, y0 + bh / 2);

        ctx.fillStyle = p.grid;
        ctx.fillRect(bx, y0, bw, bh);
        if (state.enActive) {
          ctx.fillStyle = phCols[i] + 'aa';
          ctx.fillRect(bx, y0, duties[i] * bw, bh);
        }
        ctx.strokeStyle = p.border;
        ctx.strokeRect(bx, y0, bw, bh);

        ctx.fillStyle = p.text;
        ctx.textAlign = 'left';
        ctx.fillText(state.enActive ? `${(duties[i] * 100).toFixed(0)}%` : 'Hi-Z', bx + bw + 8, y0 + bh / 2);
      }

      // Right Bottom: Phase Current Sine Waveforms (IA, IB, IC)
      const botY = pad * 2 + topH;
      const botH = h - botY - pad;
      drawPanelFrame(ctx, rightX, botY, rightW, botH, '3-PHASE CURRENTS (IA, IB, IC)', p);
      const gx = rightX + 36;
      const gy = botY + 26;
      const gw = rightW - 48;
      const gh = botH - 40;
      const mapY = (v) => gy + gh * (0.5 - v * 0.42);

      ctx.strokeStyle = p.axis;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx, mapY(0));
      ctx.lineTo(gx + gw, mapY(0));
      ctx.stroke();

      const offsets = [0, -TAU / 3, TAU / 3];
      for (let ph = 0; ph < 3; ph++) {
        ctx.strokeStyle = state.enActive ? phCols[ph] : p.muted;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let k = 0; k <= 120; k++) {
          const th = (k / 120) * TAU;
          const val = state.enActive ? Math.cos(th + offsets[ph]) : 0;
          const x = gx + (k / 120) * gw;
          const y = mapY(val);
          if (k === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      const curX = gx + (state.theta / TAU) * gw;
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(curX, gy);
      ctx.lineTo(curX, gy + gh);
      ctx.stroke();

      shell.stats.innerHTML =
        `<span>Mode: <strong>${state.mode6Pwm ? '6-PWM Complementary' : '3-PWM (INH + EN)'}</strong></span>` +
        `<span>Modulation: <strong>${state.svpwm ? 'SVPWM' : 'SinePWM'}</strong></span>` +
        `<span>Active Sector: <strong>${ROMAN[sectorIdx]} (${deg(state.theta).toFixed(0)}°)</strong></span>` +
        `<span>PWM Pins Used: <strong>${state.mode6Pwm ? '6 PWM (Complementary Timer)' : '3 PWM + 3 EN GPIO'}</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => state.playing);
  }

  /* ==========================================================================
   * 2. stepper_driver_topology (docs/drivers/stepper_drivers.md)
   * ======================================================================= */
  function mountStepperDriverTopology(root) {
    const shell = createShell(
      root,
      '2-Phase Stepper Driver: 4-PWM Dual H-Bridge vs 2-PWM (PWM + DIR)',
      'Watch Coil A (cos θe) and Coil B (sin θe) reverse polarity across electrical quadrants Q1–Q4',
      375
    );

    const state = {
      playing: true,
      mode4Pwm: true, // true = 4-PWM Dual H-Bridge, false = 2-PWM (PWM + DIR)
      speed: 0.6,     // rev/s
      theta: rad(35),
      flow: 0,
    };

    function rad(d) {
      return (d * Math.PI) / 180;
    }

    let lc;
    addButton(
      shell.controls,
      'Pause',
      (btn) => {
        state.playing = !state.playing;
        btn.textContent = state.playing ? 'Pause' : 'Play';
        btn.classList.toggle('active', state.playing);
        lc.wake();
      },
      true
    );

    addButton(
      shell.controls,
      'Topology: 4-PWM Dual H-Bridge',
      (btn) => {
        state.mode4Pwm = !state.mode4Pwm;
        btn.textContent = state.mode4Pwm ? 'Topology: 4-PWM Dual H-Bridge' : 'Topology: 2-PWM (PWM + DIR)';
        btn.classList.toggle('active', state.mode4Pwm);
        lc.wake();
      },
      true
    );

    addSlider(
      shell.controls,
      'Speed',
      0.2,
      2.0,
      0.1,
      state.speed,
      (v) => `${v.toFixed(1)} rev/s`,
      (v) => {
        state.speed = v;
        lc.wake();
      }
    );

    function render(dt) {
      if (state.playing && dt > 0) {
        state.theta = wrap2Pi(state.theta + dt * state.speed * TAU);
        state.flow = (state.flow + dt * (0.4 + state.speed * 0.5)) % 1;
      }

      const ia = Math.cos(state.theta);
      const ib = Math.sin(state.theta);
      const quad = Math.floor(state.theta / (Math.PI / 2)) + 1;

      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const pad = 10;
      const leftW = Math.max(255, Math.min(340, Math.floor(w * 0.45)));
      const rightX = leftW + pad * 1.5;
      const rightW = w - rightX - pad;

      // Left Panel: Dual H-Bridge (Bridge A -> Coil A, Bridge B -> Coil B)
      drawPanelFrame(ctx, pad, pad, leftW - pad * 0.5, h - pad * 2, 'DUAL H-BRIDGE (COIL A & COIL B)', p);
      const lInnerW = leftW - pad * 0.5;
      const halfH = (h - pad * 2 - 36) / 2;

      const drawMiniHBridge = (yTop, title, cur, col, p1Lbl, p2Lbl) => {
        const cx = pad + lInnerW / 2;
        const topY = yTop + 22;
        const midY = yTop + halfH * 0.54;
        const botY = yTop + halfH - 18;
        const dx = Math.min(82, lInnerW * 0.30);
        const lx = cx - dx;
        const rx = cx + dx;

        ctx.fillStyle = col;
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.fillText(title, pad + 12, yTop + 12);

        // Vbus & GND
        ctx.strokeStyle = p.a;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(lx - 14, topY);
        ctx.lineTo(rx + 14, topY);
        ctx.stroke();

        ctx.strokeStyle = p.muted;
        ctx.beginPath();
        ctx.moveTo(lx - 14, botY);
        ctx.lineTo(rx + 14, botY);
        ctx.stroke();

        // Legs & coil bridge
        ctx.strokeStyle = p.border;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(lx, topY);
        ctx.lineTo(lx, botY);
        ctx.moveTo(rx, topY);
        ctx.lineTo(rx, botY);
        ctx.moveTo(lx, midY);
        ctx.lineTo(rx, midY);
        ctx.stroke();

        // Active path + animated arrows
        const mag = Math.abs(cur);
        if (mag > 0.06) {
          const pts =
            cur > 0
              ? [[cx, topY], [lx, topY], [lx, midY], [rx, midY], [rx, botY], [cx, botY]]
              : [[cx, topY], [rx, topY], [rx, midY], [lx, midY], [lx, botY], [cx, botY]];
          ctx.strokeStyle = col + '55';
          ctx.lineWidth = 2 + mag * 3.5;
          ctx.beginPath();
          pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
          ctx.stroke();
          drawFlowArrows(ctx, pts, state.flow, col, 28);
        }

        // 4 small FET blocks
        const qOn = cur >= 0 ? [true, false, false, true] : [false, true, true, false];
        const coords = [
          [lx, (topY + midY) / 2],
          [lx, (midY + botY) / 2],
          [rx, (topY + midY) / 2],
          [rx, (midY + botY) / 2],
        ];
        coords.forEach((pt, idx) => {
          const on = mag > 0.06 && qOn[idx];
          ctx.fillStyle = on ? col + '33' : p.panel;
          ctx.strokeStyle = on ? col : p.border;
          ctx.lineWidth = 1.5;
          ctx.fillRect(pt[0] - 11, pt[1] - 8, 22, 16);
          ctx.strokeRect(pt[0] - 11, pt[1] - 8, 22, 16);
        });

        // Coil box in center
        ctx.fillStyle = p.panel;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.8;
        ctx.fillRect(cx - 28, midY - 12, 56, 24);
        ctx.strokeRect(cx - 28, midY - 12, 56, 24);
        ctx.fillStyle = p.text;
        ctx.font = '700 9px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cur >= 0 ? `${p1Lbl} -> ${p2Lbl}` : `${p2Lbl} -> ${p1Lbl}`, cx, midY);
      };

      drawMiniHBridge(pad + 22, `BRIDGE A (Ia = ${ia.toFixed(2)})`, ia, p.a, 'A+', 'A-');
      drawMiniHBridge(pad + 26 + halfH, `BRIDGE B (Ib = ${ib.toFixed(2)})`, ib, p.c, 'B+', 'B-');

      // Right Panel: 4-PWM or 2-PWM Synchronized Traces across Q1..Q4
      const rTitle = state.mode4Pwm
        ? '4-PWM SIGNALS (PWM1A, PWM1B, PWM2A, PWM2B)'
        : '2-PWM SIGNALS (PWM_A, DIR_A, PWM_B, DIR_B)';
      drawPanelFrame(ctx, rightX, pad, rightW, h - pad * 2, rTitle, p);

      const gx = rightX + 54;
      const gw = rightW - 68;
      const topPad = pad + 30;
      const availH = h - pad * 2 - 54;
      const rowStep = availH / 4;
      const trH = Math.max(28, rowStep - 16);

      // Quadrant dividers Q1..Q4
      for (let q = 0; q < 4; q++) {
        const qx = gx + (q / 4) * gw;
        ctx.strokeStyle = p.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(qx, topPad - 4);
        ctx.lineTo(qx, topPad + availH - 6);
        ctx.stroke();

        ctx.fillStyle = q + 1 === quad ? p.accent : p.muted;
        ctx.font = '700 9px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`Q${q + 1}`, qx + gw / 8, topPad + availH + 8);
      }

      const traces = state.mode4Pwm
        ? [
            { lbl: 'PWM1A', col: p.a, fn: (th) => Math.max(0, Math.cos(th)) },
            { lbl: 'PWM1B', col: p.a, fn: (th) => Math.max(0, -Math.cos(th)) },
            { lbl: 'PWM2A', col: p.c, fn: (th) => Math.max(0, Math.sin(th)) },
            { lbl: 'PWM2B', col: p.c, fn: (th) => Math.max(0, -Math.sin(th)) },
          ]
        : [
            { lbl: 'PWM_A', col: p.a, fn: (th) => Math.abs(Math.cos(th)) },
            { lbl: 'DIR_A', col: p.warn, fn: (th) => (Math.cos(th) >= 0 ? 1 : 0), digital: true },
            { lbl: 'PWM_B', col: p.c, fn: (th) => Math.abs(Math.sin(th)) },
            { lbl: 'DIR_B', col: p.cyan, fn: (th) => (Math.sin(th) >= 0 ? 1 : 0), digital: true },
          ];

      traces.forEach((tr, idx) => {
        const y0 = topPad + idx * rowStep;
        const yBot = y0 + trH;

        ctx.strokeStyle = p.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(gx, yBot);
        ctx.lineTo(gx + gw, yBot);
        ctx.stroke();

        ctx.fillStyle = tr.col;
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(tr.lbl, gx - 8, y0 + trH / 2);

        ctx.strokeStyle = tr.col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        const N = 160;
        for (let i = 0; i <= N; i++) {
          const th = (i / N) * TAU;
          const v = tr.fn(th);
          const x = gx + (i / N) * gw;
          const y = yBot - v * trH;
          if (i === 0) ctx.moveTo(x, y);
          else {
            if (tr.digital) {
              const prevV = tr.fn(((i - 1) / N) * TAU);
              if (prevV !== v) ctx.lineTo(x, yBot - prevV * trH);
            }
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
      });

      // Playhead cursor
      const curX = gx + (state.theta / TAU) * gw;
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(curX, topPad - 4);
      ctx.lineTo(curX, topPad + availH - 6);
      ctx.stroke();

      shell.stats.innerHTML =
        `<span>Topology: <strong>${state.mode4Pwm ? '4-PWM (Dual H-Bridge)' : '2-PWM (PWM + DIR)'}</strong></span>` +
        `<span>Ia: <strong style="color:${p.a}">${ia.toFixed(2)}</strong></span>` +
        `<span>Ib: <strong style="color:${p.c}">${ib.toFixed(2)}</strong></span>` +
        `<span>Quadrant: <strong>Q${quad} (${deg(state.theta).toFixed(0)}°)</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => state.playing);
  }

  /* ==========================================================================
   * 3. dc_1pwm_vs_2pwm (docs/drivers/dc_drivers.md)
   * ======================================================================= */
  function mountDc1PwmVs2Pwm(root) {
    const shell = createShell(
      root,
      'DC Driver Gate-Drive Timing: 1-PWM (PWM+DIR) vs 2-PWM (Sign-Mag / Locked Anti-Phase)',
      'Compare switching waveforms and H-bridge current recirculation across signed duty commands',
      365
    );

    const state = {
      scheme: '1pwm', // '1pwm' | '2pwm_sm' | '2pwm_lap'
      cmd: 60,        // -100..+100 %
      flow: 0,
    };

    let lc;
    const schemeBtns = {};
    const syncSchemes = () => {
      Object.entries(schemeBtns).forEach(([k, b]) => b.classList.toggle('active', k === state.scheme));
    };

    const sCmd = addSlider(
      shell.controls,
      'Command',
      -100,
      100,
      5,
      state.cmd,
      (v) => `${v > 0 ? '+' : ''}${v}%`,
      (v) => {
        state.cmd = v;
        lc.wake();
      }
    );

    schemeBtns['1pwm'] = addButton(
      shell.controls,
      '1-PWM (PWM+DIR)',
      () => {
        state.scheme = '1pwm';
        syncSchemes();
        lc.wake();
      },
      true
    );
    schemeBtns['2pwm_sm'] = addButton(shell.controls, '2-PWM Sign-Mag', () => {
      state.scheme = '2pwm_sm';
      syncSchemes();
      lc.wake();
    });
    schemeBtns['2pwm_lap'] = addButton(shell.controls, '2-PWM Locked Anti-Phase', () => {
      state.scheme = '2pwm_lap';
      syncSchemes();
      lc.wake();
    });
    addButton(shell.controls, 'Zero (0%)', () => {
      state.cmd = 0;
      sCmd.set(0);
      lc.wake();
    });

    function render(dt) {
      const mag = Math.abs(state.cmd) / 100;
      const spd = mag > 0.02 ? 0.25 + mag * 0.75 : state.scheme === '2pwm_lap' ? 0.25 : 0;
      state.flow = (state.flow + dt * spd) % 1;

      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const pad = 10;
      const leftW = Math.max(255, Math.min(340, Math.floor(w * 0.45)));
      const rightX = leftW + pad * 1.5;
      const rightW = w - rightX - pad;

      // Left Panel: 4-MOSFET H-Bridge + Motor Armature
      drawPanelFrame(ctx, pad, pad, leftW - pad * 0.5, h - pad * 2, 'H-BRIDGE CURRENT PATH (Q1–Q4)', p);
      const lInnerW = leftW - pad * 0.5;
      const cx = pad + lInnerW / 2;
      const topY = pad + 44;
      const midY = h * 0.52;
      const botY = h - pad - 34;
      const dx = Math.min(92, lInnerW * 0.32);
      const lx = cx - dx;
      const rx = cx + dx;

      // Rails
      ctx.strokeStyle = p.a;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lx - 18, topY);
      ctx.lineTo(rx + 18, topY);
      ctx.stroke();

      ctx.strokeStyle = p.muted;
      ctx.beginPath();
      ctx.moveTo(lx - 18, botY);
      ctx.lineTo(rx + 18, botY);
      ctx.stroke();

      ctx.strokeStyle = p.border;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(lx, topY);
      ctx.lineTo(lx, botY);
      ctx.moveTo(rx, topY);
      ctx.lineTo(rx, botY);
      ctx.moveTo(lx, midY);
      ctx.lineTo(rx, midY);
      ctx.stroke();

      const forward = state.cmd > 0;
      const reverse = state.cmd < 0;
      const zero = state.cmd === 0;

      if (forward) {
        const pts = [[cx, topY], [lx, topY], [lx, midY], [rx, midY], [rx, botY], [cx, botY]];
        ctx.strokeStyle = p.ok + '55';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        pts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
        ctx.stroke();
        drawFlowArrows(ctx, pts, state.flow, p.ok, 28);
      } else if (reverse) {
        const pts = [[cx, topY], [rx, topY], [rx, midY], [lx, midY], [lx, botY], [cx, botY]];
        ctx.strokeStyle = p.c + '55';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        pts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
        ctx.stroke();
        drawFlowArrows(ctx, pts, state.flow, p.c, 28);
      } else if (state.scheme === '2pwm_sm' || state.scheme === '1pwm') {
        const pts = [[lx, midY], [rx, midY], [rx, botY], [lx, botY], [lx, midY]];
        ctx.strokeStyle = p.warn + '55';
        ctx.lineWidth = 4;
        ctx.beginPath();
        pts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
        ctx.stroke();
      }

      const lapActive = state.scheme === '2pwm_lap';
      const fets = [
        { x: lx, y: (topY + midY) / 2, id: 'Q1', on: forward || lapActive },
        { x: lx, y: (midY + botY) / 2, id: 'Q2', on: reverse || zero || lapActive },
        { x: rx, y: (topY + midY) / 2, id: 'Q3', on: reverse || lapActive },
        { x: rx, y: (midY + botY) / 2, id: 'Q4', on: forward || zero || lapActive },
      ];
      fets.forEach((f) => {
        const col = f.on ? (zero && !lapActive ? p.warn : p.ok) : p.border;
        ctx.fillStyle = f.on ? col + '2e' : p.panel;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.8;
        ctx.fillRect(f.x - 24, f.y - 14, 48, 28);
        ctx.strokeRect(f.x - 24, f.y - 14, 48, 28);
        ctx.fillStyle = f.on ? p.text : p.muted;
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(f.id, f.x, f.y - 4);
        ctx.fillStyle = f.on ? col : p.muted;
        ctx.font = '600 8px ui-monospace, monospace';
        ctx.fillText(lapActive ? 'PWM' : f.on ? 'ON' : 'OFF', f.x, f.y + 7);
      });

      // Center motor circle
      ctx.beginPath();
      ctx.arc(cx, midY, 24, 0, TAU);
      ctx.fillStyle = p.panel;
      ctx.fill();
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.fillStyle = p.text;
      ctx.font = '700 13px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('M', cx, midY - 3);
      ctx.fillStyle = p.muted;
      ctx.font = '700 8px ui-monospace, monospace';
      ctx.fillText(forward ? 'CW' : reverse ? 'CCW' : lapActive ? 'HOLD' : 'BRAKE', cx, midY + 9);

      // Right Panel: Gate-Drive PWM Timing Waveforms (2 Periods)
      const rTitle =
        state.scheme === '1pwm'
          ? '1-PWM TIMING: PWM (MAGNITUDE) + DIR (POLARITY)'
          : state.scheme === '2pwm_sm'
          ? '2-PWM SIGN-MAGNITUDE: IN1 (FWD PWM) / IN2 (REV PWM)'
          : '2-PWM LOCKED ANTI-PHASE: COMPLEMENTARY IN1 / IN2 (50% = 0V)';
      drawPanelFrame(ctx, rightX, pad, rightW, h - pad * 2, rTitle, p);

      const gx = rightX + 46;
      const gw = rightW - 60;
      const periods = 2;

      // Compute duty ratios for the 2 input pins
      let sig1 = { lbl: 'PWM', duty: mag, col: p.accent, isConst: false };
      let sig2 = { lbl: 'DIR', duty: state.cmd >= 0 ? 1 : 0, col: p.cyan, isConst: true };
      if (state.scheme === '2pwm_sm') {
        sig1 = { lbl: 'IN1', duty: state.cmd > 0 ? mag : 0, col: p.ok, isConst: false };
        sig2 = { lbl: 'IN2', duty: state.cmd < 0 ? mag : 0, col: p.c, isConst: false };
      } else if (state.scheme === '2pwm_lap') {
        const dLap = 0.5 + (state.cmd / 200); // -100% -> 0, 0% -> 0.5, +100% -> 1.0
        sig1 = { lbl: 'IN1', duty: dLap, col: p.ok, isConst: false };
        sig2 = { lbl: 'IN2', duty: 1 - dLap, col: p.c, isConst: false, inverted: true };
      }

      const drawDigitalPwm = (y0, sh, s) => {
        ctx.fillStyle = s.col;
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(s.lbl, gx - 8, y0 + sh / 2);

        ctx.strokeStyle = p.grid;
        ctx.lineWidth = 1;
        ctx.strokeRect(gx, y0, gw, sh);

        ctx.strokeStyle = s.col;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        if (s.isConst || s.duty <= 0.001 || s.duty >= 0.999) {
          const y = s.duty >= 0.5 ? y0 : y0 + sh;
          ctx.moveTo(gx, y);
          ctx.lineTo(gx + gw, y);
        } else {
          for (let k = 0; k < periods; k++) {
            const x0 = gx + (k / periods) * gw;
            const x1 = gx + ((k + 1) / periods) * gw;
            const pw = s.duty * (gw / periods);
            const xEdge = s.inverted ? x1 - pw : x0 + pw;
            if (!s.inverted) {
              if (k === 0) ctx.moveTo(x0, y0 + sh);
              ctx.lineTo(x0, y0);
              ctx.lineTo(xEdge, y0);
              ctx.lineTo(xEdge, y0 + sh);
              ctx.lineTo(x1, y0 + sh);
            } else {
              if (k === 0) ctx.moveTo(x0, y0 + sh);
              ctx.lineTo(xEdge, y0 + sh);
              ctx.lineTo(xEdge, y0);
              ctx.lineTo(x1, y0);
              ctx.lineTo(x1, y0 + sh);
            }
          }
        }
        ctx.stroke();
      };

      const sigH = 54;
      drawDigitalPwm(pad + 38, sigH, sig1);
      drawDigitalPwm(pad + 38 + sigH + 34, sigH, sig2);

      // Bottom bar: Resulting Effective Winding Voltage (V_out = V_IN1 - V_IN2)
      const vY = pad + 38 + (sigH + 34) * 2 + 6;
      const vH = 56;
      ctx.fillStyle = p.muted;
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('V_AVG', gx - 8, vY + vH / 2);

      ctx.strokeStyle = p.grid;
      ctx.strokeRect(gx, vY, gw, vH);
      const midV = vY + vH / 2;
      ctx.strokeStyle = p.axis;
      ctx.beginPath();
      ctx.moveTo(gx, midV);
      ctx.lineTo(gx + gw, midV);
      ctx.stroke();

      const vAvgNorm = state.cmd / 100;
      const avgY = midV - vAvgNorm * (vH * 0.44);
      ctx.fillStyle = vAvgNorm >= 0 ? p.okFill : p.blueFill;
      ctx.fillRect(gx, Math.min(midV, avgY), gw, Math.abs(avgY - midV));
      ctx.strokeStyle = vAvgNorm >= 0 ? p.ok : p.c;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(gx, avgY);
      ctx.lineTo(gx + gw, avgY);
      ctx.stroke();

      ctx.fillStyle = p.text;
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`Effective Winding Voltage: ${vAvgNorm >= 0 ? '+' : ''}${vAvgNorm.toFixed(2)} Vbus`, gx + gw / 2, vY + vH + 16);

      const schemeName =
        state.scheme === '1pwm'
          ? '1-PWM (PWM + DIR)'
          : state.scheme === '2pwm_sm'
          ? '2-PWM Sign-Magnitude'
          : '2-PWM Locked Anti-Phase';
      shell.stats.innerHTML =
        `<span>Scheme: <strong>${schemeName}</strong></span>` +
        `<span>Pin 1 (${sig1.lbl}): <strong>${(sig1.duty * 100).toFixed(0)}%</strong></span>` +
        `<span>Pin 2 (${sig2.lbl}): <strong>${sig2.isConst ? (sig2.duty ? 'HIGH (FWD)' : 'LOW (REV)') : (sig2.duty * 100).toFixed(0) + '%'}</strong></span>` +
        `<span>Effective V: <strong>${vAvgNorm >= 0 ? '+' : ''}${vAvgNorm.toFixed(2)} Vbus</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => true);
  }

  /* ==========================================================================
   * 4. smart_driver_spi_stage (docs/drivers/smart_gate_drivers.md)
   * ======================================================================= */
  function mountSmartDriverSpiStage(root) {
    const shell = createShell(
      root,
      'Smart Gate Driver Architecture (DRV8316 / DRV8311 / DRV8411A)',
      'Toggle nSLEEP, inject OCP/UVLO/OTW faults, and change CSA gain to observe SPI config & gate latch',
      385
    );

    const ICS = {
      drv8316: {
        name: 'DRV8316 (6x/3x)',
        bus: 'SPI (16-bit)',
        csaLbl: 'CSA (SOx)',
        vrefMid: true,
        desc: '3-Phase Integrated FET + 3x CSA',
      },
      drv8311: {
        name: 'DRV8311 (tSPI)',
        bus: 'tSPI (Daisy-Chain)',
        csaLbl: 'CSA (SOx)',
        vrefMid: true,
        desc: 'Compact 3-Phase + tSPI Telemetry',
      },
      drv8411a: {
        name: 'DRV8411A (H-Bridge)',
        bus: 'GPIO / PWM',
        csaLbl: 'IPROPI Mirror',
        vrefMid: false,
        desc: 'Dual H-Bridge + Integrated Current Mirror',
      },
    };

    const state = {
      ic: 'drv8316',
      nSleep: true,      // true = awake (HIGH), false = sleep (LOW)
      faultOcp: false,
      faultUvlo: false,
      faultOtw: false,
      faultSpi: false,
      csaGain: 0.30,     // 0.15 | 0.30 | 0.60 V/A
      phaseAmp: 3.5,     // simulated phase current (A)
      spiPulse: 0,       // > 0 animates SPI packet across bus
      gatePhase: 0,
    };

    let lc;
    const triggerSpi = () => {
      state.spiPulse = 1.0;
      lc.wake();
    };

    const icBtns = {};
    const syncIc = () => {
      Object.entries(icBtns).forEach(([k, b]) => b.classList.toggle('active', k === state.ic));
    };

    Object.entries(ICS).forEach(([key, meta]) => {
      icBtns[key] = addButton(
        shell.controls,
        meta.name,
        () => {
          state.ic = key;
          syncIc();
          triggerSpi();
        },
        key === state.ic
      );
    });

    const sleepBtn = addButton(
      shell.controls,
      'nSLEEP: HIGH',
      (btn) => {
        state.nSleep = !state.nSleep;
        btn.textContent = state.nSleep ? 'nSLEEP: HIGH' : 'nSLEEP: LOW (SLEEP)';
        btn.classList.toggle('active', state.nSleep);
        lc.wake();
      },
      true
    );

    const faultBtn = addButton(
      shell.controls,
      'Inject Fault (OCP/OTW)',
      (btn) => {
        if (!state.faultOcp && !state.faultOtw) {
          state.faultOcp = true;
          state.faultOtw = true;
          btn.textContent = 'Clear Faults (SPI CLR)';
          btn.classList.add('active');
        } else {
          state.faultOcp = false;
          state.faultUvlo = false;
          state.faultOtw = false;
          state.faultSpi = false;
          btn.textContent = 'Inject Fault (OCP/OTW)';
          btn.classList.remove('active');
          triggerSpi();
        }
        lc.wake();
      },
      false
    );

    const gainCycle = [0.15, 0.30, 0.60];
    let gainIdx = 1;
    addButton(shell.controls, 'CSA Gain: 0.30 V/A', (btn) => {
      gainIdx = (gainIdx + 1) % gainCycle.length;
      state.csaGain = gainCycle[gainIdx];
      btn.textContent = `CSA Gain: ${state.csaGain.toFixed(2)} V/A`;
      triggerSpi();
    });

    addSlider(
      shell.controls,
      'I_phase',
      0,
      8.0,
      0.5,
      state.phaseAmp,
      (v) => `${v.toFixed(1)} A`,
      (v) => {
        state.phaseAmp = v;
        lc.wake();
      }
    );

    function render(dt) {
      if (dt > 0) {
        state.gatePhase = (state.gatePhase + dt * 0.9) % 1;
        if (state.spiPulse > 0) state.spiPulse = Math.max(0, state.spiPulse - dt * 1.4);
      }

      const meta = ICS[state.ic];
      const hasLatchFault = state.faultOcp || state.faultUvlo;
      const anyFault = hasLatchFault || state.faultOtw || state.faultSpi;
      const gatesEnabled = state.nSleep && !hasLatchFault;
      const effCurrent = gatesEnabled ? state.phaseAmp : 0;

      // V_ADC calculation: bidirectional centered at 1.65V for SOx, unidirectional 0..3.3V for IPROPI
      const vAdcRaw = meta.vrefMid ? 1.65 + effCurrent * state.csaGain : effCurrent * state.csaGain;
      const vAdc = clamp(vAdcRaw, 0, 3.3);
      const adcClipped = vAdcRaw > 3.3;

      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const pad = 10;
      const leftW = Math.max(305, Math.min(430, Math.floor(w * 0.57)));
      const rightX = leftW + pad * 1.5;
      const rightW = w - rightX - pad;

      // Left Panel: Animated IC Pinout & Internal Blocks
      drawPanelFrame(ctx, pad, pad, leftW - pad * 0.5, h - pad * 2, `${meta.name} — INTERNAL BLOCKS & PINOUT`, p);
      const lInnerW = leftW - pad * 0.5;

      // IC package border
      const icX = pad + 72;
      const icY = pad + 34;
      const icW = lInnerW - 144;
      const icH = h - pad * 2 - 54;

      ctx.fillStyle = hasLatchFault ? p.errFill : !state.nSleep ? p.grid : p.panel;
      ctx.strokeStyle = hasLatchFault ? p.err : !state.nSleep ? p.muted : p.c;
      ctx.lineWidth = 2;
      ctx.fillRect(icX, icY, icW, icH);
      ctx.strokeRect(icX, icY, icW, icH);

      // Left-side MCU input pins
      const pinsL = [
        { y: icY + 34, lbl: meta.bus.split(' ')[0], col: p.purple, active: state.spiPulse > 0 },
        { y: icY + 92, lbl: 'PWM', col: p.c, active: gatesEnabled },
        { y: icY + 150, lbl: 'nSLEEP', col: state.nSleep ? p.ok : p.muted, active: state.nSleep },
        { y: icY + 208, lbl: 'nFAULT', col: anyFault ? p.err : p.ok, active: anyFault },
      ];
      pinsL.forEach((pin) => {
        ctx.strokeStyle = pin.active ? pin.col : p.axis;
        ctx.lineWidth = pin.active ? 2.2 : 1.4;
        ctx.beginPath();
        ctx.moveTo(pad + 14, pin.y);
        ctx.lineTo(icX, pin.y);
        ctx.stroke();

        ctx.fillStyle = pin.col;
        ctx.font = '700 9px ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(pin.lbl, pad + 14, pin.y - 10);
      });

      // Animated SPI packet traveling into SPI Config block
      if (state.spiPulse > 0) {
        const t = 1 - state.spiPulse;
        const px = pad + 14 + t * (icX + 26 - (pad + 14));
        ctx.fillStyle = p.purple;
        ctx.fillRect(px - 8, pinsL[0].y - 4, 16, 8);
      }

      // 4 Internal Functional Blocks inside IC
      const bW = icW - 24;
      const bX = icX + 12;
      const blocks = [
        {
          y: icY + 14,
          h: 44,
          title: 'SPI / CONFIG REGISTERS',
          sub: `Gain ${state.csaGain.toFixed(2)} V/A | ${meta.bus}`,
          col: state.spiPulse > 0 ? p.purple : p.border,
          fill: state.spiPulse > 0 ? p.purple + '2e' : p.bg,
        },
        {
          y: icY + 70,
          h: 52,
          title: 'GATE DRIVE + DEAD-TIME',
          sub: !state.nSleep ? 'SLEEP (LOW-POWER)' : hasLatchFault ? 'GATES FORCED HI-Z!' : 'ACTIVE SWITCHING',
          col: hasLatchFault ? p.err : gatesEnabled ? p.ok : p.muted,
          fill: hasLatchFault ? p.errFill : gatesEnabled ? p.okFill : p.bg,
        },
        {
          y: icY + 134,
          h: 48,
          title: 'FAULT LATCH & PROTECTION',
          sub: anyFault ? 'FAULT LATCHED (nFAULT=0)' : 'ALL CLEAR (nFAULT=1)',
          col: anyFault ? p.err : p.border,
          fill: anyFault ? p.errFill : p.bg,
        },
        {
          y: icY + 194,
          h: 48,
          title: meta.csaLbl.toUpperCase(),
          sub: `V_out = ${vAdc.toFixed(2)} V (${effCurrent.toFixed(1)} A)`,
          col: gatesEnabled ? p.cyan : p.border,
          fill: gatesEnabled ? p.blueFill : p.bg,
        },
      ];

      blocks.forEach((b) => {
        ctx.fillStyle = b.fill;
        ctx.strokeStyle = b.col;
        ctx.lineWidth = 1.6;
        ctx.fillRect(bX, b.y, bW, b.h);
        ctx.strokeRect(bX, b.y, bW, b.h);

        ctx.fillStyle = p.text;
        ctx.font = '700 9px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.title, bX + bW / 2, b.y + b.h * 0.36);

        ctx.fillStyle = b.col === p.border ? p.muted : b.col;
        ctx.font = '600 8px ui-monospace, monospace';
        ctx.fillText(b.sub, bX + bW / 2, b.y + b.h * 0.72);
      });

      // Right-side output pins (OUTA/B/C & SOx/IPROPI)
      const outX1 = icX + icW;
      const outX2 = pad + lInnerW - 12;
      const outPins = [
        { y: icY + 84, lbl: 'OUTA', col: gatesEnabled ? p.a : p.muted },
        { y: icY + 108, lbl: 'OUTB', col: gatesEnabled ? p.b : p.muted },
        { y: icY + 218, lbl: meta.vrefMid ? 'SOx' : 'IPROPI', col: gatesEnabled ? p.cyan : p.muted },
      ];
      outPins.forEach((op, idx) => {
        ctx.strokeStyle = op.col;
        ctx.lineWidth = gatesEnabled ? 2 : 1.2;
        ctx.beginPath();
        ctx.moveTo(outX1, op.y);
        ctx.lineTo(outX2, op.y);
        ctx.stroke();

        if (gatesEnabled && idx < 2) {
          drawFlowArrows(ctx, [[outX1, op.y], [outX2, op.y]], state.gatePhase, op.col, 24);
        }

        ctx.fillStyle = op.col;
        ctx.font = '700 9px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.fillText(op.lbl, outX2, op.y - 9);
      });

      // Right Top: Live FAULT Status Register Bitfield
      const topH = Math.floor((h - pad * 3) * 0.48);
      drawPanelFrame(ctx, rightX, pad, rightW, topH, 'FAULT STATUS REGISTER BITFIELD (0x00)', p);

      const bits = [
        { name: 'OCP', val: state.faultOcp ? 1 : 0, desc: 'Over-Current Latch' },
        { name: 'UVLO', val: state.faultUvlo ? 1 : 0, desc: 'VM Under-Voltage' },
        { name: 'OTW', val: state.faultOtw ? 1 : 0, desc: 'Over-Temp Warn' },
        { name: 'SPI_ERR', val: state.faultSpi ? 1 : 0, desc: 'Frame / Parity Err' },
      ];
      const cellGap = 8;
      const cellW = (rightW - 24 - cellGap * 3) / 4;
      const cellY = pad + 34;
      const cellH = 66;

      bits.forEach((b, i) => {
        const cx0 = rightX + 12 + i * (cellW + cellGap);
        const active = b.val === 1;
        ctx.fillStyle = active ? p.errFill : p.bg;
        ctx.strokeStyle = active ? p.err : p.border;
        ctx.lineWidth = active ? 2 : 1.2;
        ctx.fillRect(cx0, cellY, cellW, cellH);
        ctx.strokeRect(cx0, cellY, cellW, cellH);

        ctx.fillStyle = active ? p.err : p.muted;
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.name, cx0 + cellW / 2, cellY + 18);

        ctx.fillStyle = active ? p.err : p.ok;
        ctx.font = '700 20px ui-monospace, monospace';
        ctx.fillText(String(b.val), cx0 + cellW / 2, cellY + 46);
      });

      ctx.fillStyle = anyFault ? p.err : p.ok;
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        anyFault ? 'nFAULT PULLED LOW -> MCU ISR READS REG 0x00' : 'NO ACTIVE FAULTS -> nFAULT HIGH (IDLE)',
        rightX + rightW / 2,
        pad + topH - 20
      );

      // Right Bottom: V_ADC CSA / IPROPI Telemetry Scaling Bar
      const botY = pad * 2 + topH;
      const botH = h - botY - pad;
      drawPanelFrame(ctx, rightX, botY, rightW, botH, `${meta.csaLbl.toUpperCase()} -> MCU ADC SCALING (0 .. 3.3 V)`, p);

      const barX = rightX + 18;
      const barW = rightW - 36;
      const barY = botY + 46;
      const barH = 26;

      ctx.fillStyle = p.grid;
      ctx.fillRect(barX, barY, barW, barH);

      // Fill ADC bar
      const fillFrac = clamp(vAdc / 3.3, 0, 1);
      ctx.fillStyle = adcClipped ? p.err : p.cyan;
      ctx.fillRect(barX, barY, fillFrac * barW, barH);
      ctx.strokeStyle = p.border;
      ctx.strokeRect(barX, barY, barW, barH);

      // Midpoint Vref/2 marker for bidirectional SOx
      if (meta.vrefMid) {
        const midX = barX + barW * 0.5;
        ctx.strokeStyle = p.accent;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(midX, barY - 6);
        ctx.lineTo(midX, barY + barH + 6);
        ctx.stroke();
        ctx.fillStyle = p.accent;
        ctx.font = '700 9px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('1.65V (0A)', midX, barY - 12);
      }

      // Scale ticks 0V, 3.3V
      ctx.fillStyle = p.muted;
      ctx.font = '9px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('0.0 V', barX, barY + barH + 14);
      ctx.textAlign = 'right';
      ctx.fillText('3.3 V (VREF)', barX + barW, barY + barH + 14);

      // Formula & live readout
      ctx.fillStyle = adcClipped ? p.err : p.text;
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `V_ADC = ${vAdc.toFixed(2)} V ${adcClipped ? '(ADC SATURATED!)' : ''}`,
        rightX + rightW / 2,
        botY + botH - 42
      );
      ctx.fillStyle = p.muted;
      ctx.font = '600 9px ui-monospace, monospace';
      ctx.fillText(
        meta.vrefMid
          ? `V_SOx = 1.65 V + (${effCurrent.toFixed(1)} A × ${state.csaGain.toFixed(2)} V/A)`
          : `V_IPROPI = ${effCurrent.toFixed(1)} A × ${state.csaGain.toFixed(2)} V/A`,
        rightX + rightW / 2,
        botY + botH - 22
      );

      shell.stats.innerHTML =
        `<span>IC: <strong>${meta.name}</strong></span>` +
        `<span>nSLEEP: <strong style="color:${state.nSleep ? p.ok : p.muted}">${state.nSleep ? 'HIGH (AWAKE)' : 'LOW (SLEEP)'}</strong></span>` +
        `<span>nFAULT: <strong style="color:${anyFault ? p.err : p.ok}">${anyFault ? 'LOW (FAULT)' : 'HIGH (OK)'}</strong></span>` +
        `<span>CSA Gain: <strong>${state.csaGain.toFixed(2)} V/A</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => true);
  }

  /* --------------------------------------------------------------------------
   * 22. Diametric Magnetic Encoder & Interface Pipeline (/sensors/magnetic_sensors/)
   * ----------------------------------------------------------------------- */
  function mountMagneticEncoder3d(root) {
    const shell = createShell(
      root,
      'Diametric Magnetic Encoder & Interface Pipeline',
      'Rotate N/S disc magnet, vary air-gap, and inspect 14-bit count + frame status',
      350
    );

    const state = {
      playing: true,
      angle: 0.65,
      airGapMm: 1.5,
      iface: 'SSI',
      trace: [],
      sampleAcc: 0,
    };

    let lc;
    const playBtn = addButton(shell.controls, 'Pause', () => {
      state.playing = !state.playing;
      playBtn.textContent = state.playing ? 'Pause' : 'Play';
      playBtn.classList.toggle('active', state.playing);
      lc.wake();
    }, true);

    const angleSlider = addSlider(
      shell.controls,
      'Angle',
      0,
      360,
      1,
      Math.round(deg(state.angle)),
      (v) => `${Math.round(v)} deg`,
      (v) => {
        state.angle = rad(v);
        lc.wake();
      }
    );

    addSlider(
      shell.controls,
      'Air-Gap',
      0.5,
      5.0,
      0.1,
      state.airGapMm,
      (v) => `${v.toFixed(1)} mm`,
      (v) => {
        state.airGapMm = v;
        lc.wake();
      }
    );

    const ifaceBtns = {};
    ['SPI', 'SSI', 'I2C', 'PWM'].forEach((name) => {
      ifaceBtns[name] = addButton(
        shell.controls,
        name,
        () => {
          state.iface = name;
          Object.keys(ifaceBtns).forEach((k) => {
            ifaceBtns[k].classList.toggle('active', k === name);
          });
          lc.wake();
        },
        name === state.iface
      );
    });

    function computeCrc6(val18) {
      let crc = 0;
      for (let i = 17; i >= 0; i--) {
        const bit = (val18 >> i) & 1;
        const inv = bit ^ ((crc >> 5) & 1);
        crc = ((crc << 1) | inv) & 0x3f;
        if (inv) crc ^= 0x03;
      }
      return crc & 0x3f;
    }

    function render(dt) {
      if (state.playing && dt > 0) {
        state.angle = wrap2Pi(state.angle + 1.55 * dt);
        angleSlider.set(Math.round(deg(state.angle)) % 360);
      }

      const bField = 82 * Math.exp(-0.34 * (state.airGapMm - 0.5));
      const fieldOk = bField >= 24;
      const noiseRad = fieldOk ? 0.0015 : 0.018 * (24 / Math.max(4, bField));
      const jitter = Math.sin(state.angle * 13.0) * noiseRad;
      const sensedAngle = wrap2Pi(state.angle + jitter);
      const raw14 = Math.round((sensedAngle / TAU) * 16384) & 0x3fff;

      state.sampleAcc += dt > 0 ? dt : 0.016;
      if (state.playing || state.trace.length === 0 || state.sampleAcc >= 0.02) {
        state.sampleAcc = 0;
        state.trace.push(sensedAngle);
        if (state.trace.length > 140) state.trace.shift();
      }

      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const pad = 12;
      const leftW = Math.min(280, Math.floor(w * 0.4));
      const rightX = pad + leftW + 10;
      const rightW = w - rightX - pad;

      // Left Panel: 3D-style Diametric Magnet + Air-Gap + Sensor IC
      drawPanelFrame(ctx, pad, pad, leftW, h - pad * 2, 'DIAMETRIC MAGNET & AIR-GAP', p);
      const lcx = pad + leftW * 0.5;
      const magCy = pad + 88;
      const rx = Math.min(68, leftW * 0.28);
      const ry = 22;
      const gapPx = 22 + (state.airGapMm - 0.5) * 12;
      const icY = magCy + ry + gapPx + 14;

      // Magnet cylinder thickness
      ctx.save();
      ctx.fillStyle = p.grid;
      ctx.strokeStyle = p.border;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(lcx, magCy + 12, rx, ry, 0, 0, Math.PI);
      ctx.lineTo(lcx - rx, magCy);
      ctx.ellipse(lcx, magCy, rx, ry, 0, Math.PI, 0, true);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Top face split into N (red) and S (blue) rotating with state.angle
      const drawHalf = (startOffset, fillCol) => {
        ctx.beginPath();
        ctx.moveTo(lcx, magCy);
        for (let i = 0; i <= 32; i++) {
          const a = state.angle + startOffset + (i / 32) * Math.PI;
          ctx.lineTo(lcx + Math.cos(a) * rx, magCy + Math.sin(a) * ry);
        }
        ctx.closePath();
        ctx.fillStyle = fillCol;
        ctx.fill();
      };
      drawHalf(-Math.PI * 0.5, p.errFill);
      drawHalf(Math.PI * 0.5, p.blueFill);

      // Magnet rim & dividing line
      ctx.strokeStyle = p.axis;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(lcx, magCy, rx, ry, 0, 0, TAU);
      ctx.stroke();

      const dx = Math.cos(state.angle + Math.PI * 0.5) * rx;
      const dy = Math.sin(state.angle + Math.PI * 0.5) * ry;
      ctx.beginPath();
      ctx.moveTo(lcx - dx, magCy - dy);
      ctx.lineTo(lcx + dx, magCy + dy);
      ctx.stroke();

      // N / S labels
      const nx = lcx + Math.cos(state.angle) * (rx * 0.52);
      const ny = magCy + Math.sin(state.angle) * (ry * 0.52);
      const sx = lcx - Math.cos(state.angle) * (rx * 0.52);
      const sy = magCy - Math.sin(state.angle) * (ry * 0.52);
      ctx.font = '700 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = p.err;
      ctx.fillText('N', nx, ny);
      ctx.fillStyle = p.c;
      ctx.fillText('S', sx, sy);

      // Flux lines across air-gap
      const fluxCol = fieldOk ? p.accent : p.err;
      ctx.strokeStyle = fluxCol;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      [-0.5, 0, 0.5].forEach((f) => {
        ctx.beginPath();
        ctx.moveTo(lcx + f * rx * 0.65, magCy + ry + 12);
        ctx.lineTo(lcx + f * 24, icY);
        ctx.stroke();
      });
      ctx.setLineDash([]);

      // Air-gap dimension callout
      const dimX = lcx + rx + 16;
      ctx.strokeStyle = p.muted;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(dimX, magCy + ry + 12);
      ctx.lineTo(dimX, icY);
      ctx.stroke();
      ctx.fillStyle = fieldOk ? p.text : p.err;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${state.airGapMm.toFixed(1)}mm`, dimX + 5, (magCy + ry + 12 + icY) * 0.5);

      // Sensor IC package
      const icW = 86;
      const icH = 34;
      ctx.fillStyle = p.panel;
      ctx.strokeStyle = fieldOk ? p.ok : p.err;
      ctx.lineWidth = 1.8;
      ctx.fillRect(lcx - icW * 0.5, icY, icW, icH);
      ctx.strokeRect(lcx - icW * 0.5, icY, icW, icH);
      ctx.fillStyle = p.text;
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(state.iface === 'SSI' ? 'MT6701' : state.iface === 'I2C' ? 'AS5600' : 'AS5048A', lcx, icY + 12);
      ctx.fillStyle = fieldOk ? p.ok : p.err;
      ctx.font = '600 9.5px ui-monospace, monospace';
      ctx.fillText(`B=${bField.toFixed(1)} mT (${fieldOk ? 'OK' : 'WEAK'})`, lcx, icY + 25);
      ctx.restore();

      // Right Panel: 14-bit Gauge + [0, 2pi) Sawtooth + Frame Status
      drawPanelFrame(ctx, rightX, pad, rightW, h - pad * 2, '14-BIT OUTPUT, SAWTOOTH TRACE & FRAME STATUS', p);
      const rx0 = rightX + 14;
      const rw = rightW - 28;

      // 1) 14-bit Raw Count Gauge (0..16383)
      const gaugeY = pad + 34;
      const gaugeH = 22;
      ctx.save();
      ctx.fillStyle = p.muted;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('14-BIT RAW COUNT (0..16383)', rx0, gaugeY - 7);
      ctx.textAlign = 'right';
      ctx.fillStyle = p.text;
      ctx.fillText(`${raw14} (0x${raw14.toString(16).toUpperCase().padStart(4, '0')})`, rx0 + rw, gaugeY - 7);

      ctx.fillStyle = p.grid;
      ctx.strokeStyle = p.border;
      ctx.lineWidth = 1;
      ctx.fillRect(rx0, gaugeY, rw, gaugeH);
      ctx.strokeRect(rx0 + 0.5, gaugeY + 0.5, rw - 1, gaugeH - 1);

      const frac = raw14 / 16383;
      ctx.fillStyle = fieldOk ? p.c : p.warn;
      ctx.fillRect(rx0 + 1, gaugeY + 1, Math.max(2, (rw - 2) * frac), gaugeH - 2);
      ctx.restore();

      // 2) Normalized [0, 2pi) Sawtooth Trace
      const plotY = gaugeY + 42;
      const plotH = h - pad * 2 - 144;
      ctx.save();
      ctx.fillStyle = p.muted;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('NORMALIZED ANGLE [0, 2π) SAWTOOTH', rx0, plotY - 6);

      ctx.fillStyle = p.bg;
      ctx.strokeStyle = p.border;
      ctx.fillRect(rx0, plotY, rw, plotH);
      ctx.strokeRect(rx0 + 0.5, plotY + 0.5, rw - 1, plotH - 1);

      // Grid lines at pi and 2pi
      ctx.strokeStyle = p.grid;
      ctx.setLineDash([4, 4]);
      const midY = plotY + plotH * 0.5;
      ctx.beginPath();
      ctx.moveTo(rx0, midY);
      ctx.lineTo(rx0 + rw, midY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = p.muted;
      ctx.font = '9px ui-monospace, monospace';
      ctx.fillText('2π', rx0 + 4, plotY + 10);
      ctx.fillText('π', rx0 + 4, midY - 4);
      ctx.fillText('0', rx0 + 4, plotY + plotH - 4);

      if (state.trace.length > 1) {
        ctx.strokeStyle = p.accent;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let i = 0; i < state.trace.length; i++) {
          const tx = rx0 + (i / 139) * rw;
          const ty = plotY + plotH - (state.trace[i] / TAU) * (plotH - 6) - 3;
          if (i === 0 || Math.abs(state.trace[i] - state.trace[i - 1]) > Math.PI) {
            ctx.moveTo(tx, ty);
          } else {
            ctx.lineTo(tx, ty);
          }
        }
        ctx.stroke();
      }
      ctx.restore();

      // 3) Frame Status Box
      const boxY = plotY + plotH + 14;
      const boxH = 54;
      ctx.save();
      ctx.fillStyle = fieldOk ? p.okFill : p.errFill;
      ctx.strokeStyle = fieldOk ? p.ok : p.err;
      ctx.lineWidth = 1.2;
      ctx.fillRect(rx0, boxY, rw, boxH);
      ctx.strokeRect(rx0 + 0.5, boxY + 0.5, rw - 1, boxH - 1);

      let frameTitle = '';
      let frameDetail = '';
      const hex14 = `0x${raw14.toString(16).toUpperCase().padStart(4, '0')}`;
      if (state.iface === 'SSI') {
        const mgBits = fieldOk ? 0x0 : 0x2;
        const payload18 = (raw14 << 4) | mgBits;
        const crc6 = computeCrc6(payload18);
        frameTitle = `SSI 24-BIT FRAME (MT6701) | CRC6: ${fieldOk ? 'PASS' : 'WARN (LOW B)'}`;
        frameDetail = `D[13:0]=${hex14}  MG=${mgBits.toString(2).padStart(4, '0')}  CRC6=0x${crc6.toString(16).toUpperCase().padStart(2, '0')}`;
      } else if (state.iface === 'SPI') {
        let ones = 0;
        for (let b = 0; b < 14; b++) if ((raw14 >> b) & 1) ones++;
        const par = ones & 1;
        frameTitle = `SPI 16-BIT FRAME (AS5048A) | PARITY: EVEN OK (P=${par})`;
        frameDetail = `PAR=${par}  EF=${fieldOk ? 0 : 1}  ANG[13:0]=${hex14}  ERR=${fieldOk ? 'NONE' : 'MAG_WEAK'}`;
      } else if (state.iface === 'I2C') {
        const agc = Math.min(255, Math.round(60 + state.airGapMm * 36));
        frameTitle = `I2C REGISTER READ (0x36) | MD=${fieldOk ? 1 : 0}  ML=${fieldOk ? 0 : 1}`;
        frameDetail = `RAW_ANGLE=${hex14}  AGC=${agc}/255  STATUS=${fieldOk ? 'LOCKED' : 'MAG_TOO_WEAK'}`;
      } else {
        const duty = 2.0 + (sensedAngle / TAU) * 96.0;
        frameTitle = `PWM TIMER CAPTURE (1.0 kHz) | PULSE=${fieldOk ? 'VALID' : 'JITTER'}`;
        frameDetail = `DUTY=${duty.toFixed(2)}%  COUNT=${raw14}  THETA=${sensedAngle.toFixed(3)} rad`;
      }

      ctx.fillStyle = fieldOk ? p.ok : p.err;
      ctx.font = '700 10.5px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(frameTitle, rx0 + 10, boxY + 10);
      ctx.fillStyle = p.text;
      ctx.font = '600 10.5px ui-monospace, monospace';
      ctx.fillText(frameDetail, rx0 + 10, boxY + 29);
      ctx.restore();

      shell.stats.innerHTML =
        `<span>Angle: <strong>${sensedAngle.toFixed(3)} rad (${deg(sensedAngle).toFixed(1)} deg)</strong></span>` +
        `<span>14-bit Raw: <strong>${raw14} / 16383</strong></span>` +
        `<span>Flux B: <strong>${bField.toFixed(1)} mT</strong></span>` +
        `<span>Bus: <strong>${state.iface}</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => state.playing);
  }

  /* --------------------------------------------------------------------------
   * 23. TMAG5273 3D Magnetic Flux & AxisConfig (/sensors/3d_sensors/)
   * ----------------------------------------------------------------------- */
  function mountHall3dTmag(root) {
    const shell = createShell(
      root,
      'TMAG5273 3D Magnetic Flux & AxisConfig',
      '3-axis (Bx, By, Bz) sensing with selectable XY / XZ / YZ atan2 plane',
      350
    );

    const state = {
      playing: true,
      angle: 0.8,
      airGapMm: 2.0,
      axisConfig: 'XY',
    };

    let lc;
    const playBtn = addButton(shell.controls, 'Pause', () => {
      state.playing = !state.playing;
      playBtn.textContent = state.playing ? 'Pause' : 'Play';
      playBtn.classList.toggle('active', state.playing);
      lc.wake();
    }, true);

    const angleSlider = addSlider(
      shell.controls,
      'Angle',
      0,
      360,
      1,
      Math.round(deg(state.angle)),
      (v) => `${Math.round(v)} deg`,
      (v) => {
        state.angle = rad(v);
        lc.wake();
      }
    );

    addSlider(
      shell.controls,
      'Air-Gap Z',
      0.5,
      5.0,
      0.1,
      state.airGapMm,
      (v) => `${v.toFixed(1)} mm`,
      (v) => {
        state.airGapMm = v;
        lc.wake();
      }
    );

    const axisBtns = {};
    ['XY', 'XZ', 'YZ'].forEach((cfg) => {
      axisBtns[cfg] = addButton(
        shell.controls,
        `AxisConfig::${cfg}`,
        () => {
          state.axisConfig = cfg;
          Object.keys(axisBtns).forEach((k) => {
            axisBtns[k].classList.toggle('active', k === cfg);
          });
          lc.wake();
        },
        cfg === state.axisConfig
      );
    });

    function render(dt) {
      if (state.playing && dt > 0) {
        state.angle = wrap2Pi(state.angle + 1.35 * dt);
        angleSlider.set(Math.round(deg(state.angle)) % 360);
      }

      const b0 = 76 * Math.exp(-0.31 * (state.airGapMm - 0.5));
      let bx = 0;
      let by = 0;
      let bz = 0;
      let axisA = 0;
      let axisB = 0;
      let formula = '';

      if (state.axisConfig === 'XY') {
        bx = b0 * Math.cos(state.angle);
        by = b0 * Math.sin(state.angle);
        bz = b0 * 0.16;
        axisA = bx;
        axisB = by;
        formula = 'atan2(By, Bx)';
      } else if (state.axisConfig === 'XZ') {
        bx = b0 * Math.cos(state.angle);
        bz = b0 * Math.sin(state.angle);
        by = b0 * 0.12;
        axisA = bx;
        axisB = bz;
        formula = 'atan2(Bz, Bx)';
      } else {
        by = b0 * Math.cos(state.angle);
        bz = b0 * Math.sin(state.angle);
        bx = b0 * 0.12;
        axisA = by;
        axisB = bz;
        formula = 'atan2(Bz, By)';
      }
      const thetaOut = wrap2Pi(Math.atan2(axisB, axisA));

      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const pad = 12;
      const leftW = Math.min(275, Math.floor(w * 0.39));
      const rightX = pad + leftW + 10;
      const rightW = w - rightX - pad;

      // Left Panel: 3D-Projected Magnet + TMAG5273 IC
      drawPanelFrame(ctx, pad, pad, leftW, h - pad * 2, `3D GEOMETRY (${state.axisConfig} PLANE)`, p);
      const lcx = pad + leftW * 0.5;
      const icY = pad + h - pad * 2 - 74;
      const gapPx = 18 + (state.airGapMm - 0.5) * 11;
      const magY = icY - gapPx - 24;

      ctx.save();
      // 3D Magnet ellipse projected according to active plane
      const rx = state.axisConfig === 'XY' ? 54 : 38;
      const ry = state.axisConfig === 'XY' ? 18 : 32;
      ctx.fillStyle = p.errFill;
      ctx.strokeStyle = p.axis;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(lcx, magY, rx, ry, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();

      // Rotating dipole vector on magnet
      const vx = Math.cos(state.angle) * (rx * 0.8);
      const vy = Math.sin(state.angle) * (ry * 0.8);
      drawArrow(ctx, lcx - vx * 0.5, magY - vy * 0.5, lcx + vx, magY + vy, p.accent, 2.2, 7);

      // Flux lines down to TMAG5273
      ctx.strokeStyle = p.cyan;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(lcx, magY + ry);
      ctx.lineTo(lcx, icY);
      ctx.stroke();
      ctx.setLineDash([]);

      // TMAG5273 IC
      ctx.fillStyle = p.panel;
      ctx.strokeStyle = p.c;
      ctx.lineWidth = 1.8;
      ctx.fillRect(lcx - 42, icY, 84, 30);
      ctx.strokeRect(lcx - 42, icY, 84, 30);
      ctx.fillStyle = p.text;
      ctx.font = '700 10.5px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TMAG5273', lcx, icY + 15);

      // X, Y, Z coordinate triad
      const ox = pad + 26;
      const oy = icY + 26;
      drawArrow(ctx, ox, oy, ox + 26, oy, p.a, 1.5, 5);
      drawArrow(ctx, ox, oy, ox - 14, oy + 12, p.b, 1.5, 5);
      drawArrow(ctx, ox, oy, ox, oy - 26, p.c, 1.5, 5);
      ctx.font = '700 9.5px ui-monospace, monospace';
      ctx.fillStyle = p.a;
      ctx.fillText('X', ox + 32, oy);
      ctx.fillStyle = p.b;
      ctx.fillText('Y', ox - 20, oy + 14);
      ctx.fillStyle = p.c;
      ctx.fillText('Z', ox, oy - 33);

      ctx.fillStyle = p.muted;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.fillText(`Z = ${state.airGapMm.toFixed(1)} mm`, lcx, icY + 46);
      ctx.restore();

      // Right Panel: 3 Bipolar mT Bars + atan2 Dial
      drawPanelFrame(ctx, rightX, pad, rightW, h - pad * 2, '3-AXIS FLUX DENSITY (mT) & ATAN2 DIAL', p);
      const barsW = Math.floor(rightW * 0.54);
      const bx0 = rightX + 14;
      const dialCx = rightX + barsW + (rightW - barsW) * 0.5;
      const dialCy = pad + (h - pad * 2) * 0.54;
      const dialR = Math.min(68, (rightW - barsW) * 0.37);

      const axes = [
        { name: 'Bx', val: bx, active: state.axisConfig.includes('X'), col: p.a },
        { name: 'By', val: by, active: state.axisConfig.includes('Y'), col: p.b },
        { name: 'Bz', val: bz, active: state.axisConfig.includes('Z'), col: p.c },
      ];

      axes.forEach((ax, idx) => {
        const y = pad + 48 + idx * 78;
        const bw = barsW - 24;
        const midX = bx0 + bw * 0.5;
        ctx.save();
        ctx.fillStyle = ax.active ? p.text : p.muted;
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`${ax.name} ${ax.active ? '(ACTIVE)' : '(OFF-AXIS)'}`, bx0, y - 10);
        ctx.textAlign = 'right';
        ctx.fillText(`${ax.val >= 0 ? '+' : ''}${ax.val.toFixed(1)} mT`, bx0 + bw, y - 10);

        ctx.fillStyle = p.grid;
        ctx.strokeStyle = p.border;
        ctx.fillRect(bx0, y, bw, 22);
        ctx.strokeRect(bx0 + 0.5, y + 0.5, bw - 1, 21);

        const norm = clamp(ax.val / 80, -1, 1);
        const fillW = Math.abs(norm) * (bw * 0.5 - 2);
        ctx.fillStyle = ax.active ? ax.col : p.axis;
        if (norm >= 0) {
          ctx.fillRect(midX, y + 2, fillW, 18);
        } else {
          ctx.fillRect(midX - fillW, y + 2, fillW, 18);
        }

        // Zero center tick
        ctx.strokeStyle = p.text;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(midX, y - 2);
        ctx.lineTo(midX, y + 24);
        ctx.stroke();
        ctx.restore();
      });

      // atan2 Polar Dial
      ctx.save();
      ctx.strokeStyle = p.border;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(dialCx, dialCy, dialR, 0, TAU);
      ctx.stroke();

      ctx.strokeStyle = p.grid;
      ctx.beginPath();
      ctx.moveTo(dialCx - dialR, dialCy);
      ctx.lineTo(dialCx + dialR, dialCy);
      ctx.moveTo(dialCx, dialCy - dialR);
      ctx.lineTo(dialCx, dialCy + dialR);
      ctx.stroke();

      const px = dialCx + Math.cos(thetaOut) * (dialR - 6);
      const py = dialCy - Math.sin(thetaOut) * (dialR - 6);
      drawArrow(ctx, dialCx, dialCy, px, py, p.accent, 2.4, 8);

      ctx.fillStyle = p.text;
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(formula, dialCx, dialCy - dialR - 18);
      ctx.fillStyle = p.accent;
      ctx.fillText(`${thetaOut.toFixed(3)} rad (${deg(thetaOut).toFixed(1)} deg)`, dialCx, dialCy + dialR + 20);
      ctx.restore();

      shell.stats.innerHTML =
        `<span>AxisConfig: <strong>${state.axisConfig}</strong></span>` +
        `<span>Bx: <strong>${bx.toFixed(1)} mT</strong></span>` +
        `<span>By: <strong>${by.toFixed(1)} mT</strong></span>` +
        `<span>Bz: <strong>${bz.toFixed(1)} mT</strong></span>` +
        `<span>θ: <strong>${thetaOut.toFixed(3)} rad</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => state.playing);
  }

  /* --------------------------------------------------------------------------
   * 24. Multi-Zone Thermal Protection & NTC Curve (/sensors/temperature/)
   * ----------------------------------------------------------------------- */
  function mountThermalZones(root) {
    const shell = createShell(
      root,
      'Multi-Zone Thermal Protection & NTC Curve',
      'Adjust zone temperatures and LT limits; inspect NTC R(T) and V_ADC(T)',
      360
    );

    const zones = [
      { name: 'MOSFET', reg: '0x142', temp: 52, limit: 85, bit: 'BIT 2', isNtc: true },
      { name: 'MCU',    reg: '0x16A', temp: 44, limit: 85, bit: 'BIT 6', isNtc: false },
      { name: 'Motor',  reg: '0x16E', temp: 68, limit: 100, bit: 'BIT 7', isNtc: true },
    ];

    const beta = 3950;
    const r25 = 10000;
    const rSeries = 10000;
    const vRef = 3.3;

    function ntcResistance(tempC) {
      const tk = tempC + 273.15;
      return r25 * Math.exp(beta * (1 / tk - 1 / 298.15));
    }

    function ntcVoltage(tempC) {
      const r = ntcResistance(tempC);
      return vRef * (r / (rSeries + r));
    }

    let lc;
    zones.forEach((z) => {
      addSlider(
        shell.controls,
        `${z.name} T`,
        0,
        135,
        1,
        z.temp,
        (v) => `${Math.round(v)} C`,
        (v) => {
          z.temp = v;
          lc.wake();
        }
      );
      addSlider(
        shell.controls,
        `${z.name} LT`,
        40,
        130,
        1,
        z.limit,
        (v) => `${Math.round(v)} C`,
        (v) => {
          z.limit = v;
          lc.wake();
        }
      );
    });

    function render() {
      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const pad = 12;
      const leftW = Math.min(310, Math.floor(w * 0.44));
      const rightX = pad + leftW + 10;
      const rightW = w - rightX - pad;

      // Left Panel: 3 Thermal Zone Cards
      drawPanelFrame(ctx, pad, pad, leftW, h - pad * 2, 'THERMAL ZONES & FAULT STATUS', p);
      let anyFault = false;
      const cardX = pad + 10;
      const cardW = leftW - 20;
      const cardH = 74;

      zones.forEach((z, idx) => {
        const cy = pad + 32 + idx * (cardH + 10);
        const fault = z.temp >= z.limit;
        if (fault) anyFault = true;

        ctx.save();
        ctx.fillStyle = fault ? p.errFill : p.okFill;
        ctx.strokeStyle = fault ? p.err : p.border;
        ctx.lineWidth = fault ? 1.5 : 1;
        ctx.fillRect(cardX, cy, cardW, cardH);
        ctx.strokeRect(cardX + 0.5, cy + 0.5, cardW - 1, cardH - 1);

        ctx.fillStyle = p.text;
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(`${z.name} (${z.reg})`, cardX + 8, cy + 8);

        ctx.textAlign = 'right';
        ctx.fillStyle = fault ? p.err : p.ok;
        ctx.fillText(fault ? `OVER_TEMP (${z.bit})` : 'OK', cardX + cardW - 8, cy + 8);

        // Bar from 0..140 C
        const bx = cardX + 8;
        const bw = cardW - 16;
        const by = cy + 30;
        const bh = 14;
        ctx.fillStyle = p.panel;
        ctx.strokeStyle = p.border;
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

        const tFrac = clamp(z.temp / 140, 0, 1);
        const lFrac = clamp(z.limit / 140, 0, 1);
        ctx.fillStyle = fault ? p.err : p.c;
        ctx.fillRect(bx + 1, by + 1, Math.max(2, (bw - 2) * tFrac), bh - 2);

        // LT limit marker
        const lx = bx + bw * lFrac;
        ctx.strokeStyle = p.warn;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(lx, by - 3);
        ctx.lineTo(lx, by + bh + 3);
        ctx.stroke();

        ctx.fillStyle = p.muted;
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`T = ${z.temp.toFixed(0)} C`, bx, cy + 52);
        ctx.textAlign = 'right';
        ctx.fillText(`LT = ${z.limit.toFixed(0)} C`, bx + bw, cy + 52);
        ctx.restore();
      });

      // HardwareErrorStatus summary bar
      const sumY = pad + 32 + 3 * (cardH + 10);
      const sumH = h - pad * 2 - (sumY - pad) - 8;
      ctx.save();
      ctx.fillStyle = anyFault ? p.errFill : p.okFill;
      ctx.strokeStyle = anyFault ? p.err : p.ok;
      ctx.fillRect(cardX, sumY, cardW, sumH);
      ctx.strokeRect(cardX + 0.5, sumY + 0.5, cardW - 1, sumH - 1);
      ctx.fillStyle = anyFault ? p.err : p.ok;
      ctx.font = '700 10.5px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        anyFault ? 'FAULT 0x140 -> TorqueEnable = 0 (COAST)' : '0x140 CLEAR -> TorqueEnable = 1 (RUN)',
        cardX + cardW * 0.5,
        sumY + sumH * 0.5
      );
      ctx.restore();

      // Right Panel: NTC V_ADC(T) & R_NTC(T) Curve
      drawPanelFrame(ctx, rightX, pad, rightW, h - pad * 2, 'NTC THERMISTOR BETA=3950 CURVE (0..140 C)', p);
      const gx = rightX + 42;
      const gy = pad + 34;
      const gw = rightW - 58;
      const gh = h - pad * 2 - 74;

      ctx.save();
      ctx.fillStyle = p.bg;
      ctx.strokeStyle = p.border;
      ctx.fillRect(gx, gy, gw, gh);
      ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);

      // Grid lines
      ctx.strokeStyle = p.grid;
      for (let i = 1; i < 4; i++) {
        const yy = gy + (gh * i) / 4;
        ctx.beginPath();
        ctx.moveTo(gx, yy);
        ctx.lineTo(gx + gw, yy);
        ctx.stroke();
      }

      // Plot V_ADC(T) curve (0..3.3V)
      ctx.strokeStyle = p.c;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let t = 0; t <= 140; t += 2) {
        const px = gx + (t / 140) * gw;
        const v = ntcVoltage(t);
        const py = gy + gh - (v / vRef) * gh;
        if (t === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Axis labels
      ctx.fillStyle = p.muted;
      ctx.font = '9.5px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('3.3V', gx - 4, gy + 8);
      ctx.fillText('1.65V', gx - 4, gy + gh * 0.5 + 3);
      ctx.fillText('0.0V', gx - 4, gy + gh);
      ctx.textAlign = 'center';
      ctx.fillText('0 C', gx, gy + gh + 14);
      ctx.fillText('70 C', gx + gw * 0.5, gy + gh + 14);
      ctx.fillText('140 C', gx + gw, gy + gh + 14);

      // Operating points for MOSFET and Motor NTC zones
      [
        { z: zones[0], col: p.accent, dy: -10 },
        { z: zones[2], col: p.purple, dy: 14 },
      ].forEach(({ z, col, dy }) => {
        const px = gx + (clamp(z.temp, 0, 140) / 140) * gw;
        const v = ntcVoltage(z.temp);
        const rK = ntcResistance(z.temp) / 1000;
        const py = gy + gh - (v / vRef) * gh;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, TAU);
        ctx.fill();
        ctx.font = '700 9.5px ui-monospace, monospace';
        ctx.textAlign = px > gx + gw * 0.65 ? 'right' : 'left';
        ctx.fillText(`${z.name}: ${v.toFixed(2)}V (${rK.toFixed(1)}k)`, px + (px > gx + gw * 0.65 ? -8 : 8), py + dy);
      });
      ctx.restore();

      const rMos = ntcResistance(zones[0].temp) / 1000;
      const rMot = ntcResistance(zones[2].temp) / 1000;
      shell.stats.innerHTML =
        `<span>MOSFET: <strong>${zones[0].temp} C (${rMos.toFixed(1)} kΩ)</strong></span>` +
        `<span>MCU: <strong>${zones[1].temp} C</strong></span>` +
        `<span>Motor: <strong>${zones[2].temp} C (${rMot.toFixed(1)} kΩ)</strong></span>` +
        `<span>State: <strong>${anyFault ? 'FAULT COAST' : 'NORMAL'}</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => false);
  }

  function mountHall3d2DofJoint(root) {
    const shell = createShell(
      root,
      'TMAG5273 2-DOF Spherical Joint 3D Sensing',
      'Drag the joint or use sliders: Pitch = atan2(Bx, Bz), Roll = atan2(By, Bz)',
      370
    );

    const state = {
      playing: true,
      t: 0,
      pitchDeg: 18,
      rollDeg: -14,
      airGapMm: 2.2,
      dragging: false,
    };

    let lc;
    const playBtn = addButton(
      shell.controls,
      'Pause',
      () => {
        state.playing = !state.playing;
        playBtn.textContent = state.playing ? 'Pause' : 'Play';
        playBtn.classList.toggle('active', state.playing);
        lc.wake();
      },
      true
    );

    const pitchSlider = addSlider(
      shell.controls,
      'Pitch (X)',
      -45,
      45,
      1,
      state.pitchDeg,
      (v) => `${Math.round(v)} deg`,
      (v) => {
        state.playing = false;
        playBtn.textContent = 'Play';
        playBtn.classList.remove('active');
        state.pitchDeg = v;
        lc.wake();
      }
    );

    const rollSlider = addSlider(
      shell.controls,
      'Roll (Y)',
      -45,
      45,
      1,
      state.rollDeg,
      (v) => `${Math.round(v)} deg`,
      (v) => {
        state.playing = false;
        playBtn.textContent = 'Play';
        playBtn.classList.remove('active');
        state.rollDeg = v;
        lc.wake();
      }
    );

    addSlider(
      shell.controls,
      'Air-Gap Z',
      1.0,
      5.0,
      0.1,
      state.airGapMm,
      (v) => `${v.toFixed(1)} mm`,
      (v) => {
        state.airGapMm = v;
        lc.wake();
      }
    );

    addButton(shell.controls, 'Zero', () => {
      state.playing = false;
      playBtn.textContent = 'Play';
      playBtn.classList.remove('active');
      state.pitchDeg = 0;
      state.rollDeg = 0;
      pitchSlider.set(0);
      rollSlider.set(0);
      lc.wake();
    });

    function updateFromPointer(e) {
      const rect = shell.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const { w, h } = shell.getSize();
      const pad = 12;
      const leftW = Math.min(300, Math.floor(w * 0.44));
      const cx = pad + leftW * 0.5;
      const cy = pad + (h - pad * 2) * 0.56;
      const maxR = Math.min(leftW * 0.36, 90);
      const dx = clamp((x - cx) / maxR, -1, 1);
      const dy = clamp((y - cy) / maxR, -1, 1);
      state.playing = false;
      playBtn.textContent = 'Play';
      playBtn.classList.remove('active');
      state.pitchDeg = Math.round(dx * 45);
      state.rollDeg = Math.round(-dy * 45);
      pitchSlider.set(state.pitchDeg);
      rollSlider.set(state.rollDeg);
      lc.wake();
    }

    shell.canvas.addEventListener('pointerdown', (e) => {
      const rect = shell.canvas.getBoundingClientRect();
      const { w } = shell.getSize();
      const leftW = Math.min(300, Math.floor(w * 0.44));
      if (e.clientX - rect.left <= leftW + 16) {
        state.dragging = true;
        shell.canvas.setPointerCapture(e.pointerId);
        updateFromPointer(e);
      }
    });
    shell.canvas.addEventListener('pointermove', (e) => {
      if (state.dragging) updateFromPointer(e);
    });
    shell.canvas.addEventListener('pointerup', (e) => {
      if (state.dragging) {
        state.dragging = false;
        try {
          shell.canvas.releasePointerCapture(e.pointerId);
        } catch (_) {}
      }
    });

    function render(dt) {
      if (state.playing && dt > 0) {
        state.t += dt;
        state.pitchDeg = Math.round(32 * Math.cos(state.t * 1.1));
        state.rollDeg = Math.round(28 * Math.sin(state.t * 1.65));
        pitchSlider.set(state.pitchDeg);
        rollSlider.set(state.rollDeg);
      }

      const pitch = rad(state.pitchDeg);
      const roll = rad(state.rollDeg);
      // Dipole-like 3D flux vector from an axial magnet tilted by (pitch, roll)
      const b0 = 84 * Math.exp(-0.28 * (state.airGapMm - 1.0));
      const nx = Math.sin(pitch) * Math.cos(roll);
      const ny = Math.sin(roll);
      const nz = Math.cos(pitch) * Math.cos(roll);
      const bx = b0 * nx;
      const by = b0 * ny;
      const bz = b0 * nz;
      const bMag = Math.hypot(bx, by, bz);

      const estPitch = deg(Math.atan2(bx, bz));
      const estRoll = deg(Math.atan2(by, Math.hypot(bx, bz)));
      const tiltTotal = deg(Math.acos(clamp(nz, -1, 1)));

      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const pad = 12;
      const leftW = Math.min(300, Math.floor(w * 0.44));
      const rightX = pad + leftW + 10;
      const rightW = w - rightX - pad;

      // Left Panel: 2-DOF Ball-and-Socket Joint + Axial Magnet + TMAG5273 IC
      drawPanelFrame(ctx, pad, pad, leftW, h - pad * 2, '2-DOF SPHERICAL JOINT (DRAG)', p);
      const cx = pad + leftW * 0.5;
      const icY = h - pad - 44;
      const gapPx = 14 + (state.airGapMm - 1.0) * 9;
      const pivotY = icY - gapPx - 34;

      ctx.save();
      // Socket cup under pivot
      ctx.strokeStyle = p.axis;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, pivotY, 44, 0.22 * Math.PI, 0.78 * Math.PI);
      ctx.stroke();

      // TMAG5273 IC package on PCB below socket
      ctx.fillStyle = p.panel;
      ctx.strokeStyle = p.cyan;
      ctx.lineWidth = 1.6;
      ctx.fillRect(cx - 28, icY - 10, 56, 20);
      ctx.strokeRect(cx - 28, icY - 10, 56, 20);
      ctx.fillStyle = p.text;
      ctx.font = 'bold 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('TMAG5273', cx, icY + 4);

      // Ball joint sphere
      ctx.fillStyle = p.blueFill;
      ctx.strokeStyle = p.c;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, pivotY, 32, 0, TAU);
      ctx.fill();
      ctx.stroke();

      // Projected 2-DOF stem & axial magnet tip
      const stemLen = 78;
      const tipX = cx + Math.sin(pitch) * stemLen;
      const tipY = pivotY - Math.cos(pitch) * Math.cos(roll) * stemLen * 0.72 - Math.sin(roll) * 28;
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, pivotY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      // End-effector knob
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.arc(tipX, tipY, 9, 0, TAU);
      ctx.fill();

      // Embedded axial magnet N/S inside bottom of sphere pointing toward IC
      const magX = cx - nx * 22;
      const magY = pivotY + nz * 22 - ny * 8;
      ctx.fillStyle = p.err;
      ctx.beginPath();
      ctx.arc(magX, magY, 6, 0, TAU);
      ctx.fill();

      // 3D flux arrow from magnet toward IC
      ctx.strokeStyle = p.ok;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(magX, magY);
      ctx.lineTo(cx, icY - 12);
      ctx.stroke();
      ctx.setLineDash([]);

      // Air-gap label
      ctx.fillStyle = p.muted;
      ctx.font = '10px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`z = ${state.airGapMm.toFixed(1)} mm`, cx + 34, (pivotY + icY) * 0.5 + 10);
      ctx.restore();

      // Right Panel Top: 3-Axis Flux Bars (Bx, By, Bz)
      const topH = 140;
      drawPanelFrame(ctx, rightX, pad, rightW, topH, '3-AXIS MAGNETIC FLUX (mT)', p);
      const axes = [
        { label: 'Bx (Pitch)', val: bx, color: p.a },
        { label: 'By (Roll)', val: by, color: p.b },
        { label: 'Bz (Axial)', val: bz, color: p.c },
      ];
      const barLeft = rightX + 86;
      const barW = Math.max(80, rightW - 156);
      const midBarX = barLeft + barW * 0.5;
      axes.forEach((ax, i) => {
        const y = pad + 42 + i * 32;
        ctx.fillStyle = p.text;
        ctx.font = '11px ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.fillText(ax.label, rightX + 12, y + 4);

        ctx.fillStyle = p.grid;
        ctx.fillRect(barLeft, y - 7, barW, 14);
        ctx.strokeStyle = p.axis;
        ctx.beginPath();
        ctx.moveTo(midBarX, y - 9);
        ctx.lineTo(midBarX, y + 9);
        ctx.stroke();

        const norm = clamp(ax.val / 85, -1, 1);
        const bw = norm * (barW * 0.5);
        ctx.fillStyle = ax.color;
        ctx.fillRect(bw >= 0 ? midBarX : midBarX + bw, y - 7, Math.abs(bw), 14);

        ctx.fillStyle = p.muted;
        ctx.textAlign = 'right';
        ctx.fillText(`${ax.val >= 0 ? '+' : ''}${ax.val.toFixed(1)}`, rightX + rightW - 12, y + 4);
      });

      // Right Panel Bottom: 2-DOF Workspace Reticle (Pitch vs Roll)
      const botY = pad + topH + 10;
      const botH = h - pad - botY;
      drawPanelFrame(ctx, rightX, botY, rightW, botH, '2-DOF JOINT WORKSPACE (PITCH vs ROLL)', p);
      const rcx = rightX + rightW * 0.5;
      const rcy = botY + botH * 0.56;
      const radPx = Math.min(rightW * 0.36, botH * 0.36, 74);

      ctx.save();
      ctx.strokeStyle = p.grid;
      ctx.lineWidth = 1;
      [0.5, 1.0].forEach((s) => {
        ctx.beginPath();
        ctx.arc(rcx, rcy, radPx * s, 0, TAU);
        ctx.stroke();
      });
      ctx.strokeStyle = p.axis;
      ctx.beginPath();
      ctx.moveTo(rcx - radPx - 10, rcy);
      ctx.lineTo(rcx + radPx + 10, rcy);
      ctx.moveTo(rcx, rcy - radPx - 10);
      ctx.lineTo(rcx, rcy + radPx + 10);
      ctx.stroke();

      const px = rcx + (estPitch / 45) * radPx;
      const py = rcy - (estRoll / 45) * radPx;
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rcx, rcy);
      ctx.lineTo(px, py);
      ctx.stroke();

      ctx.fillStyle = p.ok;
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, TAU);
      ctx.fill();

      ctx.fillStyle = p.muted;
      ctx.font = '10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('+45 deg Roll', rcx, rcy - radPx - 14);
      ctx.textAlign = 'left';
      ctx.fillText('+45 Pitch', rcx + radPx + 8, rcy + 3);
      ctx.restore();

      shell.stats.innerHTML =
        `<span>Pitch: <strong>${estPitch.toFixed(1)} deg</strong></span>` +
        `<span>Roll: <strong>${estRoll.toFixed(1)} deg</strong></span>` +
        `<span>Total Tilt: <strong>${tiltTotal.toFixed(1)} deg</strong></span>` +
        `<span>|B|: <strong>${bMag.toFixed(1)} mT</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => state.playing);
  }


  /* ==========================================================================
   * 26. BareBoot Handoff, SoftResetMailbox & BootLoopGuard (/bareboot/)
   * ======================================================================= */
  function mountBareBootHandoff(root) {
    const shell = createShell(
      root,
      'BareBoot Handsfree Handoff & BootLoopGuard',
      'Single-slot flash layout, SoftResetMailbox (0x5984E3FA6CA1589B), and 3-strike recovery',
      310
    );

    const state = {
      mode: 'app_running', // 'app_running' | 'recovery_mailbox' | 'recovery_bootloop'
      mailbox: false,
      strikes: 0,
      trigger: 'Power-On Reset (250 ms boot window elapsed)',
      phase: 0,
    };

    let lc;
    const btns = {};

    function setActiveBtn(key) {
      Object.entries(btns).forEach(([k, b]) => b.classList.toggle('active', k === key));
    }

    btns.normal = addButton(shell.controls, 'Normal Boot', () => {
      if (state.strikes >= 3) {
        state.mode = 'recovery_bootloop';
        state.mailbox = false;
        state.trigger = 'BootLoopGuard >= 3: BareBoot intercepted boot';
        setActiveBtn('crash');
      } else {
        state.mode = 'app_running';
        state.mailbox = false;
        state.trigger = 'Normal Boot -> BareBoot jumped to App Slot';
        setActiveBtn('normal');
      }
      lc.wake();
    }, true);

    btns.f0 = addButton(shell.controls, '0xF0 Strobe', () => {
      state.strikes = 0;
      state.mailbox = true;
      state.mode = 'recovery_mailbox';
      state.trigger = 'I2C 0xF0 Strobe -> SoftResetMailbox -> BareBoot Parked';
      setActiveBtn('f0');
      lc.wake();
    });

    btns.i3c = addButton(shell.controls, 'I3C RSTACT', () => {
      state.strikes = 0;
      state.mailbox = true;
      state.mode = 'recovery_mailbox';
      state.trigger = 'I3C CCC RSTACT (0x02) -> SoftResetMailbox -> BareBoot Parked';
      setActiveBtn('i3c');
      lc.wake();
    });

    btns.crash = addButton(shell.controls, 'Simulate App Crash', () => {
      state.mailbox = false;
      if (state.strikes < 3) {
        state.strikes += 1;
      }
      if (state.strikes >= 3) {
        state.mode = 'recovery_bootloop';
        state.trigger = 'Strike 3/3: BootLoopGuard locked into BareBoot Recovery';
      } else {
        state.mode = 'app_running';
        state.trigger = `IWDG / Fault Reset #${state.strikes} -> Rebooted to App (Strike ${state.strikes}/3)`;
      }
      setActiveBtn('crash');
      lc.wake();
    });

    btns.health = addButton(shell.controls, 'Health Clear (50ms)', () => {
      if (state.mode === 'app_running') {
        state.strikes = 0;
        state.trigger = 'App healthy >= 50 ms: BootLoopGuard cleared to 0/3';
        setActiveBtn('health');
      } else {
        state.trigger = 'Parked in BareBoot (flash valid app or Reset to exit)';
      }
      lc.wake();
    });

    btns.reset = addButton(shell.controls, 'Reset', () => {
      state.mode = 'app_running';
      state.mailbox = false;
      state.strikes = 0;
      state.trigger = 'Power-On Reset (250 ms boot window elapsed)';
      setActiveBtn('normal');
      lc.wake();
    });

    function drawBox(ctx, x, y, w, h, fill, stroke, label, sub, p, labelColor) {
      ctx.save();
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.5;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      ctx.fillStyle = labelColor || p.text;
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + w / 2, sub ? y + h / 2 - 7 : y + h / 2);
      if (sub) {
        ctx.fillStyle = p.muted;
        ctx.font = '500 10px ui-monospace, monospace';
        ctx.fillText(sub, x + w / 2, y + h / 2 + 9);
      }
      ctx.restore();
    }

    function render(dt) {
      state.phase = (state.phase + dt * 0.65) % 1;
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      const p = getPalette();
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, w, h);

      const pad = 12;
      const gap = 12;
      const topH = 144;
      const halfW = (w - pad * 2 - gap) / 2;

      // Left Panel: Flash Memory Layout
      drawPanelFrame(ctx, pad, pad, halfW, topH, 'FLASH MEMORY MAP (SINGLE-SLOT)', p);
      const fx = pad + 12;
      const fw = halfW - 24;
      const blActive = state.mode !== 'app_running';
      const appActive = state.mode === 'app_running';

      drawBox(
        ctx, fx, pad + 28, fw, 32,
        blActive ? p.amberFill : p.panel,
        blActive ? p.accent : p.border,
        'BareBoot (0x08000000)',
        blActive ? 'ACTIVE: Recovery / Flashing' : '16 KB | 250 ms Boot Window',
        p, blActive ? p.accent : p.text
      );
      drawBox(
        ctx, fx, pad + 66, fw, 36,
        appActive ? p.okFill : (state.mode === 'recovery_bootloop' ? p.errFill : p.panel),
        appActive ? p.ok : (state.mode === 'recovery_bootloop' ? p.err : p.border),
        'Application Slot (0x08004000)',
        appActive ? 'ACTIVE: User App Running (VTOR)' : (state.mode === 'recovery_bootloop' ? 'LOCKED OUT (3-Strike Fault)' : 'Idle while BareBoot parked'),
        p, appActive ? p.ok : (state.mode === 'recovery_bootloop' ? p.err : p.muted)
      );
      drawBox(
        ctx, fx, pad + 108, fw, 26,
        p.blueFill, p.c,
        'Commit / Config (0x0801C000)',
        'Ping-Pong NVM Preserved',
        p, p.c
      );

      // Right Panel: Retained SRAM State
      const rx = pad + halfW + gap;
      drawPanelFrame(ctx, rx, pad, halfW, topH, 'RETAINED SRAM (PRESERVED ON RESET)', p);
      const sx = rx + 12;
      const sw = halfW - 24;

      drawBox(
        ctx, sx, pad + 28, sw, 42,
        state.mailbox ? p.amberFill : p.panel,
        state.mailbox ? p.accent : p.border,
        'SoftResetMailbox',
        state.mailbox ? '0x5984E3FA6CA1589B (REQUEST_BOOTLOADER)' : '0x0000000000000000 (Empty)',
        p, state.mailbox ? p.accent : p.text
      );

      const guardColor = state.strikes >= 3 ? p.err : (state.strikes > 0 ? p.warn : p.ok);
      const guardFill = state.strikes >= 3 ? p.errFill : (state.strikes > 0 ? p.amberFill : p.okFill);
      drawBox(
        ctx, sx, pad + 78, sw, 56,
        guardFill, guardColor,
        `BootLoopGuard: ${state.strikes} / 3 Strikes`,
        state.strikes >= 3 ? 'AUTO-LOCKED -> BareBoot Recovery' : (state.strikes > 0 ? 'Pending 50 ms Health Clear' : 'Healthy (Cleared)'),
        p, guardColor
      );

      // Strike indicator pips inside BootLoopGuard box
      const pipW = 26;
      const pipGap = 6;
      const pipStartX = sx + sw - 12 - (3 * pipW + 2 * pipGap);
      const pipY = pad + 85;
      for (let i = 0; i < 3; i++) {
        const lit = i < state.strikes;
        ctx.fillStyle = lit ? guardColor : p.border;
        ctx.fillRect(pipStartX + i * (pipW + pipGap), pipY, pipW, 6);
      }

      // Bottom Panel: Boot & Handoff Flow
      const by = pad + topH + gap;
      const bh = h - by - pad;
      drawPanelFrame(ctx, pad, by, w - pad * 2, bh, 'BOOT & HANDOFF FLOW', p);

      const nodeY = by + 32;
      const nodeH = 44;
      const nodeW = Math.min(148, (w - pad * 2 - 96) / 4);
      const span = (w - pad * 2 - 24 - nodeW * 4) / 3;
      const x0 = pad + 12;
      const x1 = x0 + nodeW + span;
      const x2 = x1 + nodeW + span;
      const x3 = x2 + nodeW + span;
      const midY = nodeY + nodeH / 2;

      const hostActive = state.mode === 'recovery_mailbox';
      drawBox(ctx, x0, nodeY, nodeW, nodeH, hostActive ? p.blueFill : p.panel, hostActive ? p.c : p.border, 'Host Bus', 'I2C / I3C / UART / USB', p);
      drawBox(ctx, x1, nodeY, nodeW, nodeH, blActive ? p.amberFill : p.panel, blActive ? p.accent : p.border, 'BareBoot', 'Reset Entry Check', p);
      drawBox(ctx, x2, nodeY, nodeW, nodeH, state.mailbox || state.strikes > 0 ? p.amberFill : p.panel, state.mailbox || state.strikes > 0 ? p.accent : p.border, 'Retained SRAM', 'Mailbox & Guard', p);
      drawBox(ctx, x3, nodeY, nodeW, nodeH, appActive ? p.okFill : p.panel, appActive ? p.ok : p.border, 'App Slot', 'VTOR -> User App', p);

      // Animated Flow Arrows
      if (state.mode === 'app_running') {
        drawFlowArrows(ctx, [[x1 + nodeW, midY], [x2, midY]], state.phase, p.ok, 24);
        drawFlowArrows(ctx, [[x2 + nodeW, midY], [x3, midY]], state.phase, p.ok, 24);
      } else if (state.mode === 'recovery_mailbox') {
        drawFlowArrows(ctx, [[x0 + nodeW, midY], [x1, midY]], state.phase, p.c, 24);
        drawFlowArrows(ctx, [[x2, midY + 8], [x1 + nodeW, midY + 8]], state.phase, p.accent, 24);
        drawArrow(ctx, x2 + nodeW, midY, x3, midY, p.border, 1.5, 6);
      } else {
        drawFlowArrows(ctx, [[x2, midY], [x1 + nodeW, midY]], state.phase, p.err, 24);
        drawFlowArrows(ctx, [[x1 + nodeW, midY - 12], [x0 + nodeW + 10, midY - 12]], state.phase, p.err, 28);
      }

      // Status banner
      ctx.fillStyle = p.text;
      ctx.font = '600 11px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`Event: ${state.trigger}`, pad + 14, by + bh - 18);

      const modeLabel =
        state.mode === 'app_running' ? 'APP RUNNING' :
        state.mode === 'recovery_mailbox' ? 'PARKED (MAILBOX)' : 'PARKED (3-STRIKE LOCK)';
      shell.stats.innerHTML =
        `<span>State: <strong>${modeLabel}</strong></span>` +
        `<span>SoftResetMailbox: <strong>${state.mailbox ? '0x5984E3FA6CA1589B' : '0x0'}</strong></span>` +
        `<span>BootLoopGuard: <strong>${state.strikes}/3</strong></span>` +
        `<span>CommitStore: <strong>Preserved</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => true);
  }

  /* --------------------------------------------------------------------------
   * Registry & Auto-Mounting (Supports Static Load + MkDocs Material Instant Nav)
   * ----------------------------------------------------------------------- */
  function mountAngleNorm(root) {
    const shell = createShell(
      root,
      'Angle Normalization: [0, 2pi) vs Signed Shortest Error [-pi, +pi]',
      'Compare barefoc::math::normalize_angle (LUT & sectors) against signed shortest-path error',
      335
    );

    const state = {
      playing: true,
      rawDeg: 45,
    };

    let lc;
    const playBtn = addButton(
      shell.controls,
      'Pause',
      (btn) => {
        state.playing = !state.playing;
        btn.textContent = state.playing ? 'Pause' : 'Play';
        btn.classList.toggle('active', state.playing);
        lc.wake();
      },
      true
    );

    const sRaw = addSlider(
      shell.controls,
      'Raw Angle',
      -720,
      720,
      1,
      state.rawDeg,
      (v) => `${v >= 0 ? '+' : ''}${v.toFixed(0)} deg`,
      (v) => {
        state.rawDeg = v;
        lc.wake();
      }
    );

    const jumpTo = (d) => {
      state.playing = false;
      playBtn.textContent = 'Play';
      playBtn.classList.remove('active');
      state.rawDeg = d;
      sRaw.set(d);
      lc.wake();
    };
    addButton(shell.controls, '-270 deg', () => jumpTo(-270));
    addButton(shell.controls, '+450 deg', () => jumpTo(450));
    addButton(shell.controls, '-45 deg', () => jumpTo(-45));

    function drawUnitBase(ctx, cx, cy, R, p) {
      ctx.strokeStyle = p.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - R - 10, cy);
      ctx.lineTo(cx + R + 10, cy);
      ctx.moveTo(cx, cy - R - 10);
      ctx.lineTo(cx, cy + R + 10);
      ctx.stroke();

      ctx.strokeStyle = p.axis;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.stroke();

      ctx.strokeStyle = p.text;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + R - 5, cy);
      ctx.lineTo(cx + R + 5, cy);
      ctx.stroke();
    }

    function render(dt) {
      if (state.playing && dt > 0) {
        state.rawDeg += dt * 72;
        if (state.rawDeg > 720) state.rawDeg -= 1440;
        sRaw.set(state.rawDeg);
      }

      const rawRad = rad(state.rawDeg);
      const normRad = wrap2Pi(rawRad);
      const errRad = wrapPi(rawRad);
      const turns = state.rawDeg / 360;

      const p = getPalette();
      const { ctx } = shell;
      const { w, h } = shell.getSize();
      ctxClear(ctx, w, h, p.bg);

      const pad = 10;
      const colW = (w - pad * 3) / 2;
      const phH = h - pad * 2;
      const cy = pad + phH * 0.52;
      const R = Math.min(colW * 0.34, phH * 0.36);

      drawPanelFrame(ctx, pad, pad, colW, phH, '[0, 2pi) - normalize_angle (LUT / SECTORS)', p);
      const cx1 = pad + colW / 2;
      drawUnitBase(ctx, cx1, cy, R, p);

      if (normRad > 1e-4) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx1, cy);
        ctx.arc(cx1, cy, R, 0, -normRad, true);
        ctx.closePath();
        ctx.fillStyle = p.blueFill;
        ctx.fill();

        ctx.strokeStyle = p.c;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx1, cy, R * 0.68, 0, -normRad, true);
        ctx.stroke();
        ctx.restore();
      }

      const tx1 = cx1 + R * Math.cos(normRad);
      const ty1 = cy - R * Math.sin(normRad);
      drawArrow(ctx, cx1, cy, tx1, ty1, p.c, 2.6, 8);
      ctx.beginPath();
      ctx.arc(tx1, ty1, 4.5, 0, TAU);
      ctx.fillStyle = p.accent;
      ctx.fill();

      ctx.font = '700 10px ui-monospace, monospace';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = p.muted;
      ctx.textAlign = 'left';
      ctx.fillText('0 / 2pi', cx1 + R + 10, cy);
      ctx.textAlign = 'center';
      ctx.fillText('pi/2', cx1, cy - R - 14);
      ctx.textAlign = 'right';
      ctx.fillText('pi', cx1 - R - 10, cy);
      ctx.textAlign = 'center';
      ctx.fillText('3pi/2', cx1, cy + R + 14);

      ctx.fillStyle = p.c;
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.fillText(
        `theta_norm = ${normRad.toFixed(3)} rad (${deg(normRad).toFixed(1)} deg)`,
        cx1,
        pad + phH - 16
      );

      const rx = pad * 2 + colW;
      drawPanelFrame(ctx, rx, pad, colW, phH, '[-pi, +pi] - SIGNED SHORTEST ERROR', p);
      const cx2 = rx + colW / 2;
      drawUnitBase(ctx, cx2, cy, R, p);

      const isPos = errRad >= 0;
      const errCol = Math.abs(errRad) < 1e-4 ? p.muted : isPos ? p.ok : p.err;
      const errFill = isPos ? p.okFill : p.errFill;

      if (Math.abs(errRad) > 1e-4) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx2, cy);
        ctx.arc(cx2, cy, R, 0, -errRad, isPos);
        ctx.closePath();
        ctx.fillStyle = errFill;
        ctx.fill();

        ctx.strokeStyle = errCol;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx2, cy, R * 0.68, 0, -errRad, isPos);
        ctx.stroke();
        ctx.restore();
      }

      const tx2 = cx2 + R * Math.cos(errRad);
      const ty2 = cy - R * Math.sin(errRad);
      drawArrow(ctx, cx2, cy, tx2, ty2, errCol, 2.6, 8);
      ctx.beginPath();
      ctx.arc(tx2, ty2, 4.5, 0, TAU);
      ctx.fillStyle = p.accent;
      ctx.fill();

      ctx.font = '700 10px ui-monospace, monospace';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = p.muted;
      ctx.textAlign = 'left';
      ctx.fillText('0', cx2 + R + 10, cy);
      ctx.textAlign = 'center';
      ctx.fillStyle = p.ok;
      ctx.fillText('+pi/2', cx2, cy - R - 14);
      ctx.textAlign = 'right';
      ctx.fillStyle = p.muted;
      ctx.fillText('+/-pi', cx2 - R - 10, cy);
      ctx.textAlign = 'center';
      ctx.fillStyle = p.err;
      ctx.fillText('-pi/2', cx2, cy + R + 14);

      ctx.fillStyle = errCol;
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.fillText(
        `theta_err = ${errRad >= 0 ? '+' : ''}${errRad.toFixed(3)} rad (${errRad >= 0 ? '+' : ''}${deg(errRad).toFixed(1)} deg)`,
        cx2,
        pad + phH - 16
      );

      shell.stats.innerHTML =
        `<span>Raw: <strong>${rawRad >= 0 ? '+' : ''}${rawRad.toFixed(2)} rad (${state.rawDeg >= 0 ? '+' : ''}${state.rawDeg.toFixed(0)} deg)</strong></span>` +
        `<span>[0, 2pi): <strong style="color:${p.c}">${normRad.toFixed(3)} rad (${deg(normRad).toFixed(1)} deg)</strong></span>` +
        `<span>[-pi, +pi]: <strong style="color:${errCol}">${errRad >= 0 ? '+' : ''}${errRad.toFixed(3)} rad (${errRad >= 0 ? '+' : ''}${deg(errRad).toFixed(1)} deg)</strong></span>` +
        `<span>Turns: <strong>${turns >= 0 ? '+' : ''}${turns.toFixed(2)} rev</strong></span>`;
    }

    lc = attachLifecycle(shell, render, () => state.playing);
  }

  const REGISTRY = {
    svpwm: mountSvpwm,
    sine_pwm: mountSinePwm,
    quadrature: mountQuadrature,
    lowside_adc: mountLowsideAdc,
    transforms: mountTransforms,
    angle_norm: mountAngleNorm,
    pid_lpf: mountPidLpf,
    foc_torque: mountFocTorque,
    trajectory_wrap: mountTrajectoryWrap,
    four_bar: mountFourBar,
    hall_sectors: mountHallSectors,
    stepper_microstep: mountStepperMicrostep,
    linear_gear_backlash: mountLinearGearBacklash,
    coupled_diff: mountCoupledDiff,
    pwm_6pwm_deadtime: mountPwmDeadtime,
    dc_hbridge: mountDcHbridge,
    trapezoidal_6step: mountTrapezoidal6Step,
    pole_pairs_angle: mountPolePairsAngle,
    lpf_bode: mountLpfBode,
    bldc_3pwm_vs_6pwm: mountBldc3PwmVs6Pwm,
    stepper_driver_topology: mountStepperDriverTopology,
    dc_1pwm_vs_2pwm: mountDc1PwmVs2Pwm,
    smart_driver_spi_stage: mountSmartDriverSpiStage,
    magnetic_encoder_3d: mountMagneticEncoder3d,
    hall_3d_tmag: mountHall3dTmag,
    hall_3d_2dof_joint: mountHall3d2DofJoint,
    thermal_zones: mountThermalZones,
    bareboot_handoff: mountBareBootHandoff,
  };

  function mountAll(scope = document) {
    injectStyles();
    scope.querySelectorAll('.bfoc-viz[data-viz]').forEach((el) => {
      if (el.dataset.bfocMounted) return;
      const fn = REGISTRY[el.dataset.viz];
      if (!fn) return;
      el.dataset.bfocMounted = '1';
      fn(el);
    });
  }

  window.BareFOCViz = { mountAll };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => mountAll());
  } else {
    mountAll();
  }

  // Hook into MkDocs Material instant navigation if active
  if (window.document$ && typeof window.document$.subscribe === 'function') {
    window.document$.subscribe(() => mountAll());
  }
})();