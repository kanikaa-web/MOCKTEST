/* HYDRA THERMOPILE — Core Simulation, Input, and High-DPI Canvas Renderer */
(function () {
  const VW = 1280;
  const VH = 720;
  const HOT_STREAM_TEMP = 0.60;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);

  function formatClock(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  /* Seeded PRNG for consistent procedural stone/grit textures */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* Cool aqua through warm stone to ember flow color (temp 0..1) */
  function tempColor(temp, alpha = 1) {
    const t = clamp(temp, 0, 1);
    let r, g, b;
    if (t < 0.58) {
      const k = t / 0.58;
      r = lerp(39, 54, k);
      g = lerp(105, 183, k);
      b = lerp(129, 193, k);
    } else if (t < 0.78) {
      const k = (t - 0.58) / 0.2;
      r = lerp(54, 244, k);
      g = lerp(183, 222, k);
      b = lerp(193, 169, k);
    } else if (t < 0.9) {
      const k = (t - 0.78) / 0.12;
      r = lerp(244, 195, k);
      g = lerp(222, 104, k);
      b = lerp(169, 57, k);
    } else {
      const k = (t - 0.9) / 0.1;
      r = lerp(195, 255, k);
      g = lerp(104, 139, k);
      b = lerp(57, 52, k);
    }
    return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${alpha})`;
  }

  function tempCoreColor(temp, alpha = 1) {
    const t = clamp(temp, 0, 1);
    let r, g, b;
    if (t < 0.58) {
      const k = t / 0.58;
      r = lerp(92, 150, k);
      g = lerp(224, 255, k);
      b = lerp(255, 225, k);
    } else if (t < 0.78) {
      const k = (t - 0.58) / 0.2;
      r = lerp(150, 255, k);
      g = lerp(255, 245, k);
      b = lerp(225, 190, k);
    } else {
      const k = (t - 0.78) / 0.22;
      r = 255;
      g = lerp(245, 204, k);
      b = lerp(190, 120, k);
    }
    return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${alpha})`;
  }

  /* Sample a quadratic Bezier edge into evenly usable polyline + length */
  function buildEdgeGeometry(a, b, curveOffset) {
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenChord = Math.hypot(dx, dy) || 1;
    // Perpendicular vector
    const nx = -dy / lenChord;
    const ny = dx / lenChord;
    const cx = mx + nx * curveOffset;
    const cy = my + ny * curveOffset;

    const steps = 28;
    const pts = [];
    let length = 0;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const omt = 1 - t;
      const x = omt * omt * a.x + 2 * omt * t * cx + t * t * b.x;
      const y = omt * omt * a.y + 2 * omt * t * cy + t * t * b.y;
      if (i > 0) {
        length += dist(pts[i - 1].x, pts[i - 1].y, x, y);
      }
      pts.push({ x, y, s: length });
    }
    return { pts, length, cx, cy };
  }

  function pointAlongEdge(edge, frac) {
    const target = clamp(frac, 0, 1) * edge.length;
    const pts = edge.pts;
    for (let i = 1; i < pts.length; i++) {
      if (pts[i].s >= target || i === pts.length - 1) {
        const seg = pts[i].s - pts[i - 1].s || 1;
        const k = clamp((target - pts[i - 1].s) / seg, 0, 1);
        return {
          x: lerp(pts[i - 1].x, pts[i].x, k),
          y: lerp(pts[i - 1].y, pts[i].y, k),
          ang: Math.atan2(pts[i].y - pts[i - 1].y, pts[i].x - pts[i - 1].x)
        };
      }
    }
    return { x: pts[0].x, y: pts[0].y, ang: 0 };
  }

  function minDistToEdge(edge, px, py) {
    let best = Infinity;
    let bestFrac = 0.5;
    const pts = edge.pts;
    for (let i = 0; i < pts.length; i++) {
      const d = dist(pts[i].x, pts[i].y, px, py);
      if (d < best) {
        best = d;
        bestFrac = pts[i].s / (edge.length || 1);
      }
    }
    return { dist: best, frac: bestFrac };
  }

  class HydraGame {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.sound = new window.SoundEngine();

      // DOM elements
      this.hud = document.querySelector('.console');
      this.hudLevelNum = document.getElementById('hudLevelNum');
      this.hudLevelName = document.getElementById('hudLevelName');
      this.empWidget = document.getElementById('empWidget');
      this.empFill = document.getElementById('empFill');
      this.empTimerEl = document.getElementById('empTimer');
      this.empMonitorPanel = document.getElementById('empMonitorPanel');
      this.empPhaseBadge = document.getElementById('empPhaseBadge');
      this.empWarningBanner = document.getElementById('empWarningBanner');
      this.empWarningMessage = document.getElementById('empWarningMessage');
      this.empWarningCountdown = document.getElementById('empWarningCountdown');
      this.empWarningFill = document.getElementById('empWarningFill');
      this.tutorialCoach = document.getElementById('tutorialCoach');
      this.tutorialStepEl = document.getElementById('tutorialStep');
      this.tutorialTextEl = document.getElementById('tutorialText');
      this.empTargetEl = document.getElementById('empTargetVal');
      this.empLockedEl = document.getElementById('empLockedVal');
      this.empPulsesEl = document.getElementById('empPulsesVal');
      this.empCycleEl = document.getElementById('empCycleVal');
      this.touchDpad = document.getElementById('touchDpad');
      this.touchDirections = new Map();
      this.heldDirections = new Set();
      this.integrityWidget = document.getElementById('integrityWidget');
      this.integrityEl = document.getElementById('hudIntegrity');
      this.integrityFill = document.getElementById('integrityFill');
      this.tempLabelEl = document.getElementById('tempLabel');
      this.doorChargePctEl = document.getElementById('doorChargePct');
      this.doorChargeFillEl = document.getElementById('doorChargeFill');
      this.doorPipsEl = document.getElementById('doorPips');
      this.coreListEl = document.getElementById('coreList');
      this.coreCountBadgeEl = document.getElementById('coreCountBadge');
      this.coreRows = new Map();
      this.dredgeBadge = document.getElementById('dredgeBadge');
      this.dredgeLabel = document.getElementById('dredgeBadge');
      this.hudClock = document.getElementById('hudClock');
      this.legendBar = document.getElementById('guideDrawer');
      this.guideRecommendationText = document.getElementById('guideRecommendationText');
      this.recommendedAction = null;
      this.toastEl = document.getElementById('toast');
      this.telStatusEl = document.getElementById('telStatus');
      this.statusLogEl = document.getElementById('statusLog');

      this.titleOverlay = document.getElementById('titleOverlay');
      this.pauseOverlay = document.getElementById('pauseOverlay');
      this.completeOverlay = document.getElementById('completeOverlay');

      // Viewport transform
      this.scale = 1;
      this.offsetX = 0;
      this.offsetY = 0;
      this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);

      // Game state
      this.mode = 'title'; // 'title' | 'playing' | 'paused' | 'complete'
      this.levelIndex = 0;
      this.level = null;
      this.nodes = [];
      this.nodeMap = {};
      this.edges = [];
      this.doors = [];
      this.floodgates = [];
      this.slicks = [];
      this.thermalPickup = null;
      this.thermalPickupSpawnTimer = 6;
      this.particles = [];
      this.popups = [];
      this.waves = []; // EMP / surge / dredge expanding rings
      this.hover = null; // { kind, ref, x, y }
      this.mouseV = { x: VW / 2, y: VH / 2 };

      // Dynamic timers / stats
      this.time = 0;
      this.elapsed = 0;
      this.empTimer = 10;
      this.empWarnPlayed = false;
      this.empNoticeTimer = 0;
      this.empNoticeTarget = null;
      this.lastUsedSwitchId = null;
      this.dredgeCd = 0;
      this.shake = 0;
      this.empFlash = 0;
      this.damageFlash = 0;
      this.integrity = 100;
      this.tutorialStep = -1;
      this.stats = { switches: 0, emps: 0, siltCleared: 0 };
      this.thermalWaste = 0;
      this.thermalInput = 0;
      this.thermalWastePct = 0;
      this.synergyHubs = 0;
      this.synergyBonus = 0;
      this.thermalBlackout = false;
      this.toastTimer = 0;
      this.completeDelay = 0;
      this.pendingComplete = false;

      // Animated engineer on maintenance gantry
      this.engineer = {
        x: 640,
        targetX: 640,
        y: 120,
        targetY: 120,
        facing: 1,
        actionTimer: 0,
        actionX: 640,
        actionY: 360,
        actionKind: 'wrench',
        walkPhase: 0,
        moving: false,
        knockbackX: 0,
        knockbackY: 0,
        knockbackTimer: 0
      };

      // Cached procedural basalt/stone background texture
      this.bgCanvas = this._buildBackgroundTexture();

      this._bindEvents();
      this._resize();
      this.loadLevel(0, false);

      this.lastFrame = performance.now();
      requestAnimationFrame((ts) => this._loop(ts));
    }

    _buildBackgroundTexture() {
      const c = document.createElement('canvas');
      c.width = VW;
      c.height = VH;
      const g = c.getContext('2d');
      const rng = mulberry32(4217);

      // Rich wet basalt delta base gradient
      const bgGrad = g.createLinearGradient(0, 0, VW, VH);
      bgGrad.addColorStop(0, '#182124');
      bgGrad.addColorStop(0.45, '#1d282b');
      bgGrad.addColorStop(1, '#141c1e');
      g.fillStyle = bgGrad;
      g.fillRect(0, 0, VW, VH);

      // Subtle warm glow near left ember furnaces
      const leftGlow = g.createRadialGradient(90, 390, 20, 120, 390, 420);
      leftGlow.addColorStop(0, 'rgba(255, 118, 36, 0.14)');
      leftGlow.addColorStop(1, 'rgba(255, 118, 36, 0)');
      g.fillStyle = leftGlow;
      g.fillRect(0, 0, 560, VH);

      // Subtle carved ashlar stone tiles
      g.strokeStyle = 'rgba(177, 212, 204, 0.065)';
      g.lineWidth = 1;
      const tileH = 44;
      for (let row = 0; row < Math.ceil(VH / tileH); row++) {
        const y = row * tileH;
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(VW, y);
        g.stroke();
        const offset = (row % 2) * 38;
        for (let x = offset; x < VW; x += 76) {
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x, y + tileH);
          g.stroke();
          // Occasional faint weathered block shade
          if (rng() < 0.25) {
            g.fillStyle = rng() < 0.5 ? 'rgba(173,208,198,0.028)' : 'rgba(0,0,0,0.075)';
            g.fillRect(x + 1, y + 1, 74, tileH - 2);
          }
        }
      }

      // Faint topographic delta contour rings (subtle atmospheric depth)
      g.save();
      g.strokeStyle = 'rgba(130, 158, 150, 0.045)';
      g.lineWidth = 1.5;
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        const rx = 280 + i * 150;
        const ry = 110 + i * 70;
        g.ellipse(580, 390, rx, ry, -0.04, 0, Math.PI * 2);
        g.stroke();
      }
      g.restore();

      // Subtle surface grit speckles
      for (let i = 0; i < 2400; i++) {
        const x = rng() * VW;
        const y = rng() * VH;
        const r = 0.6 + rng() * 1.4;
        g.fillStyle = rng() < 0.5
          ? `rgba(240, 224, 190, ${0.015 + rng() * 0.025})`
          : `rgba(4, 8, 10, ${0.08 + rng() * 0.08})`;
        g.fillRect(x, y, r, r);
      }

      // Eastern auxiliary bulkhead ashlar wall
      const wallX = 1122;
      const wallGrad = g.createLinearGradient(wallX, 0, VW, 0);
      wallGrad.addColorStop(0, '#263a3c');
      wallGrad.addColorStop(0.16, '#34494b');
      wallGrad.addColorStop(0.5, '#283d3f');
      wallGrad.addColorStop(1, '#17282a');
      g.fillStyle = wallGrad;
      g.fillRect(wallX, 0, VW - wallX, VH);

      g.strokeStyle = 'rgba(164, 199, 193, 0.14)';
      g.lineWidth = 1;
      for (let row = 0, y = 0; y < VH; row++, y += tileH) {
        g.beginPath();
        g.moveTo(wallX + 4, y);
        g.lineTo(VW, y);
        for (let x = wallX + 36 + (row % 2) * 34; x < VW; x += 68) {
          g.moveTo(x, y);
          g.lineTo(x, Math.min(VH, y + tileH));
        }
        g.stroke();
      }

      // Wall shadow cast onto delta basin
      const sh = g.createLinearGradient(wallX - 28, 0, wallX, 0);
      sh.addColorStop(0, 'rgba(0,0,0,0)');
      sh.addColorStop(1, 'rgba(0,0,0,0.45)');
      g.fillStyle = sh;
      g.fillRect(wallX - 28, 0, 28, VH);

      // Aqua-glazed trim line along eastern bulkhead
      g.fillStyle = '#5c8986';
      g.fillRect(wallX, 0, 4, VH);
      g.fillStyle = '#284b4c';
      g.fillRect(wallX + 4, 0, 2, VH);

      // Western foundry intake ashlar wall
      const westW = 78;
      const westGrad = g.createLinearGradient(0, 0, westW, 0);
      westGrad.addColorStop(0, '#111d20');
      westGrad.addColorStop(0.75, '#25383a');
      westGrad.addColorStop(1, '#34494a');
      g.fillStyle = westGrad;
      g.fillRect(0, 0, westW, VH);
      g.strokeStyle = 'rgba(164, 199, 193, 0.13)';
      g.lineWidth = 1;
      for (let row = 0, y = 0; y < VH; row++, y += tileH) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(westW, y);
        for (let x = 26 + (row % 2) * 18; x < westW; x += 44) {
          g.moveTo(x, y);
          g.lineTo(x, Math.min(VH, y + tileH));
        }
        g.stroke();
      }
      g.fillStyle = '#5c8986';
      g.fillRect(westW - 4, 0, 4, VH);

      // Corner stone rivets along bulkheads
      g.fillStyle = '#86b9b1';
      for (let y = 78; y < VH - 30; y += 54) {
        g.beginPath();
        g.arc(wallX + 12, y, 2.3, 0, Math.PI * 2);
        g.arc(westW - 12, y, 2.3, 0, Math.PI * 2);
        g.fill();
      }

      // Soft bottom stone parapet ledge
      const botGrad = g.createLinearGradient(0, VH - 32, 0, VH);
      botGrad.addColorStop(0, 'rgba(10,14,15,0)');
      botGrad.addColorStop(1, 'rgba(8,11,12,0.72)');
      g.fillStyle = botGrad;
      g.fillRect(0, VH - 32, VW, 32);

      return c;
    }

    _bindEvents() {
      window.addEventListener('resize', () => this._resize());
      document.addEventListener('visibilitychange', () => {
        this.lastFrame = performance.now();
      });

      if ('ResizeObserver' in window) {
        this.resizeObserver = new ResizeObserver(() => this._resize());
        this.resizeObserver.observe(this.canvas.parentElement);
      }

      this.canvas.addEventListener('mousemove', (e) => {
        const pt = this._clientToVirtual(e.clientX, e.clientY);
        this.mouseV.x = pt.x;
        this.mouseV.y = pt.y;
        this._updateHover();
      });

      this.canvas.addEventListener('mouseleave', () => {
        this.hover = null;
      });

      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        this.sound.unlock();
        if (this.mode !== 'playing') return;
        const pt = this._clientToVirtual(e.clientX, e.clientY);
        this.mouseV.x = pt.x;
        this.mouseV.y = pt.y;
        const ember = this._findEmberAt(pt.x, pt.y);
        if (ember) this._stokeEmber(ember, 0.28, 'REMOTE STOKE');
        else this._handleClick(pt.x, pt.y);
      });

      window.addEventListener('keydown', (e) => {
        const direction = this._movementDirection(e.key);
        if (direction && this.mode === 'playing') {
          this.heldDirections.add(direction);
          e.preventDefault();
          return;
        }

        if (e.code === 'Space') {
          if (this.mode === 'playing') {
            e.preventDefault();
            if (!e.repeat && !this._performNearbyAction()) this.togglePause();
          } else if (this.mode === 'paused') {
            e.preventDefault();
            this.togglePause();
          }
        } else if ((e.key === 'e' || e.key === 'E') && this.mode === 'playing') {
          e.preventDefault();
          if (!e.repeat) this._performNearbyAction();
        } else if ((e.key === 'f' || e.key === 'F') && this.mode === 'playing') {
          if (!e.repeat) this._stokeColdestEmber();
        } else if ((e.key === 'q' || e.key === 'Q') && this.mode === 'playing') {
          e.preventDefault();
          if (!e.repeat) this._toggleNextUnlockedSwitch();
        } else if (e.key === 'r' || e.key === 'R') {
          if (this.mode === 'playing' || this.mode === 'paused' || this.mode === 'complete') {
            this.startLevel(this.levelIndex);
          }
        } else if (e.key === 'm' || e.key === 'M') {
          if (!e.repeat) {
            e.preventDefault();
            this.sound.unlock();
            this.toggleMute();
          }
        } else if (e.key === 'g' || e.key === 'G') {
          if (!e.repeat) {
            e.preventDefault();
            this._toggleGuide();
          }
        } else if (/^[1-6]$/.test(e.key)) {
          const index = Number(e.key) - 1;
          if (this.mode === 'title' && index < window.HYDRA_LEVELS.length) this._selectLevel(index);
          else if (this.mode === 'playing') this._toggleSwitchHotkey(index);
        } else if (e.key === '?') {
          e.preventDefault();
          this._toggleGuide();
        } else if (e.key === 'Escape') {
          this._toggleGuide(false);
          if (this.mode === 'playing') this.togglePause();
          else if (this.mode === 'paused') this.togglePause();
        }
      });

      window.addEventListener('keyup', (e) => {
        const direction = this._movementDirection(e.key);
        if (direction) this.heldDirections.delete(direction);
      });
      window.addEventListener('blur', () => this._clearMovementInput());
      document.querySelectorAll('#touchDpad [data-move]').forEach((button) => {
        const direction = button.dataset.move;
        const release = (e) => {
          this.touchDirections.delete(e.pointerId);
          if (![...this.touchDirections.values()].includes(direction)) {
            button.classList.remove('pressed');
          }
        };
        button.addEventListener('pointerdown', (e) => {
          if (this.mode !== 'playing') return;
          e.preventDefault();
          this.touchDirections.set(e.pointerId, direction);
          button.classList.add('pressed');
          button.setPointerCapture(e.pointerId);
        });
        button.addEventListener('pointerup', release);
        button.addEventListener('pointercancel', release);
        button.addEventListener('lostpointercapture', release);
      });
      document.getElementById('touchInteract').addEventListener('click', () => {
        if (this.mode !== 'playing') return;
        this.sound.unlock();
        this._performNearbyAction();
      });

      // Title level select buttons
      document.querySelectorAll('#titleLevelSelect .lvl-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.sound.unlock();
          this._selectLevel(Number(btn.dataset.level));
        });
      });

      document.querySelectorAll('#topLevelPills .pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.sound.unlock();
          const index = Number(btn.dataset.level);
          if (this.mode === 'title') this._selectLevel(index);
          else this.startLevel(index);
        });
      });

      document.getElementById('btnStart').addEventListener('click', () => {
        this.sound.unlock();
        this.startLevel(this.levelIndex);
      });

      document.getElementById('btnGuide').addEventListener('click', () => {
        this._toggleGuide();
      });
      document.getElementById('btnCloseGuide').addEventListener('click', () => this._toggleGuide(false));

      document.getElementById('btnMute').addEventListener('click', () => {
        this.sound.unlock();
        this.toggleMute();
      });

      document.getElementById('btnRestart').addEventListener('click', () => {
        this.sound.unlock();
        this.startLevel(this.levelIndex);
      });

      document.getElementById('btnPause').addEventListener('click', () => {
        this.sound.unlock();
        this.togglePause();
      });

      document.getElementById('btnResume').addEventListener('click', () => this.togglePause());
      document.getElementById('btnPauseRestart').addEventListener('click', () => this.startLevel(this.levelIndex));
      document.getElementById('btnBackTitle').addEventListener('click', () => {
        this.mode = 'title';
        this.pauseOverlay.classList.add('hidden');
        this.completeOverlay.classList.add('hidden');
        this.hud.classList.add('hidden');
        this.legendBar.classList.add('hidden');
        this.titleOverlay.classList.remove('hidden');
        this.loadLevel(this.levelIndex, false);
      });

      document.getElementById('btnNextLevel').addEventListener('click', () => {
        this.sound.unlock();
        if (this.thermalBlackout) {
          this.startLevel(this.levelIndex);
        } else if (this.levelIndex < window.HYDRA_LEVELS.length - 1) {
          this.startLevel(this.levelIndex + 1);
        } else {
          this.startLevel(0);
        }
      });

      document.getElementById('btnReplayLevel').addEventListener('click', () => {
        this.sound.unlock();
        this.startLevel(this.levelIndex);
      });
    }

    _syncLevelButtons(index) {
      document.querySelectorAll('#titleLevelSelect [data-level], #topLevelPills [data-level]').forEach((btn) => {
        const selected = Number(btn.dataset.level) === index;
        btn.classList.toggle('active', selected);
        btn.setAttribute('aria-pressed', String(selected));
      });
    }

    _selectLevel(index) {
      const selectedIndex = clamp(index, 0, window.HYDRA_LEVELS.length - 1);
      this.loadLevel(selectedIndex, false);
    }

    _resize() {
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const width = Math.max(1, Math.round(rect.width * dpr));
      const height = Math.max(1, Math.round(rect.height * dpr));
      if (this.canvas.width !== width || this.canvas.height !== height || this.dpr !== dpr) {
        this.dpr = dpr;
        this.canvas.width = width;
        this.canvas.height = height;
      }

      const sx = rect.width / VW;
      const sy = rect.height / VH;
      this.scale = Math.min(sx, sy);
      this.offsetX = (rect.width - VW * this.scale) * 0.5;
      this.offsetY = (rect.height - VH * this.scale) * 0.5;
    }

    _clientToVirtual(cx, cy) {
      const rect = this.canvas.getBoundingClientRect();
      const x = (cx - rect.left - this.offsetX) / this.scale;
      const y = (cy - rect.top - this.offsetY) / this.scale;
      return { x, y };
    }

    _toggleGuide(forceOpen) {
      const shouldOpen = forceOpen === undefined
        ? this.legendBar.classList.contains('hidden')
        : forceOpen;
      this.legendBar.classList.toggle('hidden', !shouldOpen);
      document.getElementById('btnGuide').setAttribute('aria-expanded', String(shouldOpen));
      this._syncGuideRecommendation();
    }

    toggleMute() {
      const muted = this.sound.toggleMute();
      document.getElementById('muteLabel').textContent = muted ? 'UNMUTE' : 'MUTE';
      const muteButton = document.getElementById('btnMute');
      muteButton.setAttribute('aria-pressed', String(muted));
      muteButton.setAttribute('aria-label', muted ? 'Unmute audio' : 'Mute audio');
      muteButton.title = muted ? 'Unmute audio (M)' : 'Mute audio (M)';
      this.showToast(muted ? 'SOUND OFF' : 'SOUND ON');
    }

    togglePause() {
      if (this.mode === 'playing') {
        this._clearMovementInput();
        this.mode = 'paused';
        this.touchDpad.classList.add('hidden');
        this.pauseOverlay.classList.remove('hidden');
        document.getElementById('iconPause').classList.add('hidden');
        document.getElementById('iconPlay').classList.remove('hidden');
      } else if (this.mode === 'paused') {
        this.mode = 'playing';
        this.touchDpad.classList.remove('hidden');
        this.pauseOverlay.classList.add('hidden');
        document.getElementById('iconPause').classList.remove('hidden');
        document.getElementById('iconPlay').classList.add('hidden');
      }
    }

    showToast(msg, duration = 1.6) {
      this.toastEl.textContent = msg;
      this.toastEl.classList.remove('hidden');
      this.toastTimer = duration;
      this._recordStatus(msg);
    }

    _recordStatus(message) {
      const row = document.createElement('div');
      row.className = 'status-log-row';
      const time = document.createElement('time');
      time.textContent = formatClock(this.elapsed);
      const text = document.createElement('span');
      text.textContent = message;
      row.append(time, text);
      this.statusLogEl.append(row);
      while (this.statusLogEl.children.length > 5) {
        this.statusLogEl.removeChild(this.statusLogEl.firstElementChild);
      }
      this.statusLogEl.scrollTop = this.statusLogEl.scrollHeight;
    }

    loadLevel(index, startPlaying) {
      this.levelIndex = clamp(index, 0, window.HYDRA_LEVELS.length - 1);
      this._syncLevelButtons(this.levelIndex);
      const def = window.HYDRA_LEVELS[this.levelIndex];
      this.level = def;

      // Clone nodes with runtime fields
      this.nodes = def.nodes.map((n) => ({
        ...n,
        inEdges: [],
        outEdges: [],
        flow: n.type === 'source' ? n.flow : 0,
        temp: n.type === 'source' ? n.temp : 0,
        synergy: 0,
        stokeCooldown: 0,
        activeOut: n.activeOut ?? 0,
        lockTimer: 0,
        lockDuration: def.empLockDuration,
        rejectShake: 0,
        vaneAngle: 0,
        targetVaneAngle: 0,
        charge: 0,
        synergy: 0,
        rotorAngle: 0,
        rotorSpeed: 0,
        throttleTimer: 0,
        throttleMax: 0,
        throttleFactor: 1,
        siltCoat: 0,
        completed: false
      }));

      this.nodeMap = {};
      for (const n of this.nodes) this.nodeMap[n.id] = n;
      this._getSwitchesInHotkeyOrder().forEach((n, index) => {
        n.hotkeyIndex = index + 1;
      });

      // Build edges with cached curved geometry
      this.edges = def.edges.map((e, idx) => {
        const a = this.nodeMap[e.from];
        const b = this.nodeMap[e.to];
        const geom = buildEdgeGeometry(a, b, e.curve || 0);
        const edge = {
          id: `e${idx}`,
          from: e.from,
          to: e.to,
          outIndex: e.outIndex ?? null,
          curve: e.curve || 0,
          pts: geom.pts,
          length: geom.length,
          cx: geom.cx,
          cy: geom.cy,
          flow: 0,
          temp: 0,
          synergy: 0,
          active: true,
          silt: 0,
          pulsePhase: idx * 0.7
        };
        a.outEdges.push(edge);
        b.inEdges.push(edge);
        return edge;
      });

      // Ensure switch outEdges ordered by outIndex (0 then 1)
      for (const n of this.nodes) {
        if (n.type === 'switch') {
          n.outEdges.sort((a, b) => (a.outIndex ?? 0) - (b.outIndex ?? 0));
          const ang = this._switchTargetAngle(n);
          n.vaneAngle = ang;
          n.targetVaneAngle = ang;
        }
      }

      // Doors
      this.doors = def.doors.map((d) => ({
        ...d,
        progress: 0,
        open: false,
        openAnim: 0
      }));

      // Floodgates
      this.floodgates = def.floodgates.map((fg) => {
        const cx = this.nodeMap[fg.crossingId];
        return {
          ...fg,
          crossing: cx,
          timer: fg.offset,
          state: 'idle', // 'idle' | 'telegraph' | 'surge' | 'drain'
          surgeProgress: 0,
          warnPlayed: false,
          ang: Math.atan2(fg.exitY - fg.gy, fg.exitX - fg.gx),
          surgeLen: dist(fg.gx, fg.gy, fg.exitX, fg.exitY)
        };
      });

      this.slicks = [];
      this.thermalPickup = null;
      this.thermalPickupSpawnTimer = 6;
      this.particles = [];
      this.popups = [];
      this.waves = [];
      this.elapsed = 0;
      this.statusLogEl.textContent = '';
      this.empTimer = def.empInterval;
      this.empWarnPlayed = false;
      this.empNoticeTimer = 0;
      this.empNoticeTarget = null;
      this.lastUsedSwitchId = null;
      this.dredgeCd = 0;
      this.shake = 0;
      this.empFlash = 0;
      this.damageFlash = 0;
      this.integrity = 100;
      this.tutorialStep = -1;
      this.stats = { switches: 0, emps: 0, siltCleared: 0 };
      this.thermalWaste = 0;
      this.thermalInput = 0;
      this.thermalWastePct = 0;
      this.synergyHubs = 0;
      this.synergyBonus = 0;
      this.thermalBlackout = false;
      this.pendingComplete = false;
      this.completeDelay = 0;

      // Engineer placed on gantry center
      const gx = def.gantry.x + def.gantry.width * 0.5;
      this.engineer.x = gx;
      this.engineer.targetX = gx;
      this.engineer.y = def.gantry.y;
      this.engineer.targetY = def.gantry.y;
      this.engineer.actionTimer = 0;
      this.engineer.knockbackX = 0;
      this.engineer.knockbackY = 0;
      this.engineer.knockbackTimer = 0;
      this.engineer.moving = false;
      this._clearMovementInput();
      this.touchDpad.classList.toggle('hidden', !startPlaying);

      // Pre-compute initial flow immediately so frame 1 looks gorgeous
      this._solveFlow();
      this._rebuildDoorPips();
      this._rebuildCoreRows();
      this._syncHud();
      this.tutorialCoach.classList.add('hidden');

      if (startPlaying) {
        this.mode = 'playing';
        this.titleOverlay.classList.add('hidden');
        this.pauseOverlay.classList.add('hidden');
        this.completeOverlay.classList.add('hidden');
        this.hud.classList.remove('hidden');
        document.getElementById('iconPause').classList.remove('hidden');
        document.getElementById('iconPlay').classList.add('hidden');
        if (this.levelIndex === 0) this._setTutorialStep(0, true);
        this._syncGuideRecommendation();
        this.showToast(`SECTOR ${def.id}: ${def.name}`, 1.8);
      }
    }

    startLevel(index) {
      this.loadLevel(index, true);
    }

    _rebuildDoorPips() {
      this.doorPipsEl.innerHTML = '';
      for (const d of this.doors) {
        const pip = document.createElement('div');
        pip.className = 'door-pip';
        pip.dataset.door = d.id;
        const fill = document.createElement('div');
        fill.className = 'door-pip-fill';
        pip.appendChild(fill);
        this.doorPipsEl.appendChild(pip);
      }
    }

    _rebuildCoreRows() {
      this.coreListEl.replaceChildren();
      this.coreRows.clear();
      for (const source of this.nodes.filter((n) => n.type === 'source')) {
        const row = document.createElement('div');
        row.className = 'core-row';
        const label = document.createElement('span');
        label.className = 'core-id';
        const dot = document.createElement('i');
        dot.className = 'core-dot';
        const labelText = document.createElement('span');
        labelText.textContent = source.id.toUpperCase();
        label.append(dot, labelText);
        const bar = document.createElement('div');
        bar.className = 'core-bar';
        const fill = document.createElement('div');
        fill.className = 'core-bar-fill';
        bar.appendChild(fill);
        const temp = document.createElement('span');
        temp.className = 'core-temp';
        row.append(label, bar, temp);
        this.coreListEl.appendChild(row);
        this.coreRows.set(source.id, { row, fill, temp });
      }
    }

    _switchTargetAngle(node) {
      const targetEdge = node.outEdges[node.activeOut];
      if (!targetEdge) return 0;
      const p = pointAlongEdge(targetEdge, 0.2);
      return Math.atan2(p.y - node.y, p.x - node.x);
    }

    _updateHover() {
      const { x, y } = this.mouseV;
      if (this.mode !== 'playing') {
        this.hover = null;
        this.canvas.style.cursor = 'default';
        return;
      }

      // Priority 1: Switches
      for (const n of this.nodes) {
        if (n.type === 'source' && dist(x, y, n.x, n.y) <= 38) {
          this.hover = { kind: 'ember', ref: n, x: n.x, y: n.y };
          this.canvas.style.cursor = 'pointer';
          return;
        }
        if (n.type === 'switch' && dist(x, y, n.x, n.y) <= 30) {
          this.hover = { kind: 'switch', ref: n, x: n.x, y: n.y };
          this.canvas.style.cursor = n.lockTimer > 0 ? 'not-allowed' : 'pointer';
          return;
        }
      }

      // Priority 2: Silt slicks
      for (const s of this.slicks) {
        if (dist(x, y, s.x, s.y) <= s.radius + 10) {
          this.hover = { kind: 'slick', ref: s, x: s.x, y: s.y };
          this.canvas.style.cursor = this.dredgeCd <= 0 ? 'crosshair' : 'wait';
          return;
        }
      }

      // Priority 3: Throttled thermopiles (click to steam-clean)
      for (const n of this.nodes) {
        if (n.type === 'pile' && !n.completed && n.throttleTimer > 0 && dist(x, y, n.x, n.y) <= 34) {
          this.hover = { kind: 'pile', ref: n, x: n.x, y: n.y };
          this.canvas.style.cursor = this.dredgeCd <= 0 ? 'crosshair' : 'wait';
          return;
        }
      }

      this.hover = null;
      this.canvas.style.cursor = 'default';
    }

    _movementDirection(key) {
      return ({
        arrowup: 'up',
        w: 'up',
        arrowdown: 'down',
        s: 'down',
        arrowleft: 'left',
        a: 'left',
        arrowright: 'right',
        d: 'right'
      })[key.toLowerCase()] || null;
    }

    _clearMovementInput() {
      this.heldDirections.clear();
      this.touchDirections.clear();
      this.touchDpad.querySelectorAll('.pressed').forEach((button) => button.classList.remove('pressed'));
    }

    _performNearbyAction() {
      if (this._toggleNearbySwitch()) return true;
      return this._stokeNearbyEmber();
    }

    _toggleNearbySwitch() {
      let closest = null;
      let closestDistance = 62;
      for (const n of this.nodes) {
        if (n.type !== 'switch') continue;
        const distance = dist(this.engineer.x, this.engineer.y, n.x, n.y);
        if (distance <= closestDistance) {
          closest = n;
          closestDistance = distance;
        }
      }
      if (!closest) return false;
      this._toggleSwitchNode(closest);
      return true;
    }

    _toggleSwitchHotkey(index) {
      const switches = this._getSwitchesInHotkeyOrder();
      const target = switches[index];
      if (!target) {
        this.showToast(`NO SWITCH ${index + 1}`, 1.1);
        return;
      }
      this._toggleSwitchNode(target);
    }

    _toggleNextUnlockedSwitch() {
      const switches = this._getSwitchesInHotkeyOrder();
      const currentIndex = switches.findIndex((n) => n.id === this.lastUsedSwitchId);
      for (let step = 1; step < switches.length; step++) {
        const index = (currentIndex + step + switches.length) % switches.length;
        const target = switches[index];
        if (target.id !== this.lastUsedSwitchId && target.lockTimer <= 0) {
          this._toggleSwitchNode(target);
          return;
        }
      }
      this.showToast('NO ALTERNATIVE UNLOCKED VALVE', 1.2);
    }

    _getSwitchesInHotkeyOrder() {
      return this.nodes
        .filter((n) => n.type === 'switch')
        .sort((a, b) => a.x - b.x || a.y - b.y);
    }

    _toggleSwitchNode(node) {
      if (node.lockTimer > 0) {
        node.rejectShake = 0.28;
        this.sound.playLocked();
        this._spawnSparks(node.x, node.y, 7, '#5ce1ff');
        this._spawnPopup('EMP LOCKED', node.x, node.y - 22, '#7ceaff');
        this.showToast('VALVE EMP-LOCKED', 1.1);
        return false;
      }
      node.activeOut = node.activeOut === 0 ? 1 : 0;
      node.targetVaneAngle = this._switchTargetAngle(node);
      this.lastUsedSwitchId = node.id;
      this.stats.switches++;
      this.sound.playSwitch();
      this._spawnSparks(node.x, node.y, 8, '#ffd27d');
      this._spawnPopup(`VALVE ${node.id.toUpperCase()}`, node.x, node.y - 22, '#ffd27d');
      this._commandEngineer(node.x, node.y, 'wrench');
      this.showToast(`${node.id.toUpperCase()} ROUTED`, 1.1);
      if (this.levelIndex === 0 && this.tutorialStep === 0) this._setTutorialStep(1);
      return true;
    }

    _findEmberAt(x, y) {
      let closest = null;
      let closestDistance = Infinity;
      for (const n of this.nodes) {
        if (n.type !== 'source') continue;
        const distance = dist(x, y, n.x, n.y);
        if (distance <= 38 && distance < closestDistance) {
          closest = n;
          closestDistance = distance;
        }
      }
      return closest;
    }

    _stokeEmber(source, amount, label) {
      if (source.stokeCooldown > 0) {
        this.showToast(`EMBER READY IN ${source.stokeCooldown.toFixed(1)}s`, 1.1);
        return false;
      }
      const gained = Math.min(amount, 1 - source.temp);
      if (gained <= 0.001) {
        this.showToast('EMBER ALREADY AT 100%', 1.1);
        return false;
      }
      source.temp = clamp(source.temp + gained, 0, 1);
      source.stokeCooldown = 1.2;
      this.engineer.actionX = source.x;
      this.engineer.actionY = source.y;
      this.engineer.actionKind = 'wrench';
      this.engineer.actionTimer = 0.55;
      this._spawnSparks(source.x, source.y, 10, '#ffb35b');
      this._spawnPopup(`+${Math.round(gained * 100)}% HEAT`, source.x, source.y - 24, '#ffb35b');
      this.sound.playEmberStoke();
      this.showToast(`${label} · +${Math.round(gained * 100)}%`, 1.25);
      return true;
    }

    _stokeNearbyEmber() {
      let closest = null;
      let closestDistance = Infinity;
      for (const n of this.nodes) {
        if (n.type !== 'source') continue;
        const distance = dist(this.engineer.x, this.engineer.y, n.x, n.y);
        if (distance <= 350 && distance < closestDistance) {
          closest = n;
          closestDistance = distance;
        }
      }
      if (!closest) return false;
      this._stokeEmber(closest, 0.44, 'LOCAL STOKE');
      return true;
    }

    _stokeColdestEmber() {
      const sources = this.nodes.filter((n) => n.type === 'source');
      const coldest = sources.reduce((cold, source) => !cold || source.temp < cold.temp ? source : cold, null);
      if (coldest) this._stokeEmber(coldest, 0.20, 'COLD-CORE STOKE');
    }

    _handleClick(x, y) {
      // 1. Switch valve hit test
      for (const n of this.nodes) {
        if (n.type === 'switch' && dist(x, y, n.x, n.y) <= 31) {
          this._toggleSwitchNode(n);
          return;
        }
      }

      // 2. Silt slick dredge hit test
      let hitSlick = null;
      let bestDist = Infinity;
      for (const s of this.slicks) {
        const d = dist(x, y, s.x, s.y);
        if (d <= s.radius + 14 && d < bestDist) {
          bestDist = d;
          hitSlick = s;
        }
      }
      if (hitSlick) {
        if (this.dredgeCd > 0) {
          this.sound.playLocked();
          return;
        }
        this._triggerDredge(hitSlick.x, hitSlick.y, hitSlick);
        return;
      }

      // 3. Throttled thermopile scrub hit test
      for (const n of this.nodes) {
        if (n.type === 'pile' && !n.completed && n.throttleTimer > 0 && dist(x, y, n.x, n.y) <= 36) {
          if (this.dredgeCd > 0) {
            this.sound.playLocked();
            return;
          }
          this._triggerDredge(n.x, n.y, null, n);
          return;
        }
      }
    }

    _commandEngineer(tx, ty, kind) {
      this.engineer.targetX = clamp(tx, 32, VW - 32);
      this.engineer.targetY = clamp(ty, 38, VH - 24);
      this.engineer.actionX = tx;
      this.engineer.actionY = ty;
      this.engineer.actionKind = kind;
      this.engineer.actionTimer = 0.42;
      if (Math.abs(this.engineer.targetX - this.engineer.x) > 3) {
        this.engineer.facing = this.engineer.targetX >= this.engineer.x ? 1 : -1;
      }
    }

    _triggerDredge(x, y, primarySlick = null, targetPile = null) {
      this.dredgeCd = this.level.dredgeCooldown;
      this.sound.playDredge();
      this._commandEngineer(x, y, 'steam');
      this.shake = Math.max(this.shake, 3.2);

      this.waves.push({
        x, y, r: 8, maxR: 78, life: 0.42, maxLife: 0.42, color: 'rgba(222, 240, 224, 0.75)', lineWidth: 4
      });

      // Steam puff particles
      for (let i = 0; i < 16; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 45 + Math.random() * 90;
        this.particles.push({
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 16,
          r: 4 + Math.random() * 6,
          life: 0.45 + Math.random() * 0.28,
          maxLife: 0.72,
          color: '#e5efe6',
          kind: 'steam'
        });
      }

      // Reduce nearby slicks heavily
      let clearedAny = false;
      for (const s of this.slicks) {
        const d = dist(x, y, s.x, s.y);
        if (s === primarySlick || d <= 68) {
          s.strength -= s === primarySlick ? 0.65 : 0.42;
          s.hitFlash = 0.24;
          clearedAny = true;
        }
      }

      // Clean nearby throttled thermopiles
      for (const n of this.nodes) {
        if (n.type === 'pile' && n.throttleTimer > 0 && (n === targetPile || dist(x, y, n.x, n.y) <= 78)) {
          n.throttleTimer = Math.max(0, n.throttleTimer - 2.6);
          n.siltCoat = Math.max(0, n.siltCoat - 0.65);
          clearedAny = true;
        }
      }

      if (clearedAny) {
        this.stats.siltCleared++;
        this._spawnPopup('SILT CLEARED', x, y - 18, '#d7e8d8');
        this.showToast('AQUEDUCT DREDGED', 1.1);
      }
      this.slicks = this.slicks.filter((s) => s.strength > 0.08);
    }

    _spawnPopup(text, x, y, color) {
      this.popups.push({ text, x, y, color, life: 1.05, maxLife: 1.05 });
    }

    _spawnSparks(x, y, count, color) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 55 + Math.random() * 125;
        this.particles.push({
          x, y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 20,
          r: 1.8 + Math.random() * 2.2,
          life: 0.28 + Math.random() * 0.26,
          maxLife: 0.54,
          color,
          kind: 'spark'
        });
      }
    }

    _spawnThermalPickup() {
      const gantry = this.level.gantry;
      const minX = gantry.x + 32;
      const maxX = gantry.x + gantry.width - 32;
      let x = (minX + maxX) * 0.5;
      for (let attempt = 0; attempt < 8; attempt++) {
        x = minX + Math.random() * (maxX - minX);
        if (dist(x, gantry.y, this.engineer.x, this.engineer.y) >= 112) break;
      }
      this.thermalPickup = {
        x,
        y: gantry.y - 3,
        life: 15,
        phase: Math.random() * Math.PI * 2
      };
    }

    _updateThermalPickup(dt) {
      if (!this.thermalPickup) {
        this.thermalPickupSpawnTimer -= dt;
        if (this.thermalPickupSpawnTimer <= 0) this._spawnThermalPickup();
        return;
      }

      const pickup = this.thermalPickup;
      pickup.life -= dt;
      pickup.phase += dt * 3.2;
      if (dist(this.engineer.x, this.engineer.y, pickup.x, pickup.y) <= 38) {
        for (const source of this.nodes) {
          if (source.type === 'source') source.temp = clamp(source.temp + 0.22, 0, 1);
        }
        this.integrity = clamp(this.integrity + 10, 0, 100);
        this._spawnSparks(pickup.x, pickup.y, 20, '#6de5db');
        this._spawnPopup('CORE +22% · REPAIR +10%', pickup.x, pickup.y - 24, '#8cf5e8');
        this.sound.playPickup();
        this.waves.push({
          x: pickup.x,
          y: pickup.y,
          r: 12,
          maxR: 86,
          life: 0.62,
          maxLife: 0.62,
          color: '#8cf5e8',
          lineWidth: 3
        });
        this.thermalPickup = null;
        this.thermalPickupSpawnTimer = 8;
        this.showToast('SURGE CORE · ALL EMBERS +22% · INTEGRITY +10%', 2.2);
      } else if (pickup.life <= 0) {
        this.thermalPickup = null;
        this.thermalPickupSpawnTimer = 8;
      }
    }

    _spawnSiltSplash(x, y, dirAng, count) {
      for (let i = 0; i < count; i++) {
        const spread = (Math.random() - 0.5) * 1.4;
        const a = dirAng + spread;
        const sp = 45 + Math.random() * 135;
        this.particles.push({
          x, y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          r: 3 + Math.random() * 4.5,
          life: 0.45 + Math.random() * 0.4,
          maxLife: 0.85,
          color: Math.random() < 0.5 ? '#6e754d' : '#969c6c',
          kind: 'silt'
        });
      }
    }

    /* Deterministic left-to-right topological thermal hydraulic solver */
    _solveFlow() {
      // Reset non-source nodes & edges
      for (const n of this.nodes) {
        if (n.type !== 'source') {
          n.flow = 0;
          n.temp = 0;
        }
        n.synergy = 0;
      }
      for (const e of this.edges) {
        e.flow = 0;
        e.temp = 0;
        e.synergy = 0;
        e.silt = 0;
        e.active = true;
      }
      this.thermalInput = this.nodes.reduce(
        (sum, n) => sum + (n.type === 'source' ? n.flow * n.temp : 0),
        0
      );
      this.thermalWaste = 0;
      this.thermalWastePct = 0;
      this.synergyHubs = 0;
      this.synergyBonus = 0;

      // Apply silt slick thickness to edges
      for (const s of this.slicks) {
        if (s.edgeId) {
          const e = this.edges.find((ed) => ed.id === s.edgeId);
          if (e) e.silt = Math.max(e.silt, s.strength);
        } else if (s.nodeId) {
          const node = this.nodeMap[s.nodeId];
          if (node) {
            for (const e of node.outEdges) e.silt = Math.max(e.silt, s.strength * 0.92);
            for (const e of node.inEdges) e.silt = Math.max(e.silt, s.strength * 0.48);
          }
        }
      }

      // Sort nodes by X so DAG converges in a single crisp pass
      const ordered = [...this.nodes].sort((a, b) => a.x - b.x);
      const kCool = this.level.coolingFactor;

      for (const n of ordered) {
        if (n.type !== 'source') {
          let totalFlow = 0;
          let weightedTemp = 0;
          let inheritedSynergy = 0;
          for (const ie of n.inEdges) {
            if (ie.flow > 0.01) {
              totalFlow += ie.flow;
              weightedTemp += ie.flow * ie.temp;
              inheritedSynergy = Math.max(inheritedSynergy, ie.synergy);
            }
          }
          if (totalFlow > 0.01) {
            const hotInputs = n.inEdges
              .filter((ie) => ie.flow > 0.01 && ie.temp >= HOT_STREAM_TEMP)
              .map((ie) => ie.temp);
            let confluenceBonus = 0;
            if (hotInputs.length >= 2) {
              const coolest = Math.min(...hotInputs);
              const hottest = Math.max(...hotInputs);
              const heat = clamp((coolest - HOT_STREAM_TEMP) / (1 - HOT_STREAM_TEMP), 0, 1);
              const balance = hottest > 0 ? coolest / hottest : 0;
              confluenceBonus = 0.12 + 0.12 * heat * balance;
              this.synergyHubs++;
              this.synergyBonus = Math.max(this.synergyBonus, confluenceBonus);
            }
            n.synergy = 1 - (1 - inheritedSynergy) * (1 - confluenceBonus);
            n.flow = Math.min(totalFlow, 1.55);
            n.temp = clamp(weightedTemp / totalFlow, 0, 1);
          } else {
            n.flow = 0;
            n.temp = 0;
          }
        }

        // Propagate downstream
        if (n.type === 'switch') {
          n.outEdges.forEach((oe, idx) => {
            oe.active = idx === n.activeOut;
            if (oe.active && n.flow > 0.005) {
              this._propagateEdge(oe, n.flow, n.temp, kCool, n.synergy);
            }
          });
        } else if (n.type === 'split') {
          const count = n.outEdges.length || 1;
          const share = count === 2 ? 0.58 : 1 / count; // generous braided split efficiency
          for (const oe of n.outEdges) {
            oe.active = true;
            if (n.flow > 0.005) {
              this._propagateEdge(oe, n.flow * share, n.temp * 0.96, kCool, n.synergy);
            }
          }
        } else if (n.type === 'crossing') {
          const count = n.outEdges.length || 1;
          const share = count === 2 ? 0.62 : 1 / count;
          for (const oe of n.outEdges) {
            oe.active = true;
            if (n.flow > 0.005) {
              this._propagateEdge(oe, n.flow * share, n.temp * 0.94, kCool, n.synergy);
            }
          }
        } else if (n.type === 'source' || n.type === 'merge') {
          const count = n.outEdges.length || 1;
          for (const oe of n.outEdges) {
            oe.active = true;
            if (n.flow > 0.005) {
              this._propagateEdge(oe, n.flow / count, n.temp, kCool, n.synergy);
            }
          }
        }
      }

      this.thermalWastePct = this.thermalInput > 0.001
        ? clamp((this.thermalWaste / this.thermalInput) * 100, 0, 100)
        : 0;
    }

    _propagateEdge(edge, inFlow, inTemp, kCool, synergy = 0) {
      const lenFactor = Math.exp(-kCool * (edge.length / 1000));
      const siltDamp = 1 - 0.58 * clamp(edge.silt, 0, 1);
      edge.flow = inFlow * siltDamp;
      edge.temp = clamp(inTemp * lenFactor * (1 - 0.42 * clamp(edge.silt, 0, 1)), 0, 1);
      edge.synergy = synergy;
      this.thermalWaste += Math.max(0, inFlow * inTemp - edge.flow * edge.temp);
    }

    _fireEmp() {
      const pylon = this.level.empPylon;
      this.empTimer = this.level.empInterval;
      this.empWarnPlayed = false;
      this.empFlash = 0.55;
      this.shake = Math.max(this.shake, 7.5);
      this.stats.emps++;
      this.sound.playEmpPulse();

      this.waves.push({
        x: pylon.x,
        y: pylon.y,
        r: 12,
        maxR: 920,
        life: 0.78,
        maxLife: 0.78,
        color: 'rgba(92, 225, 255, 0.85)',
        lineWidth: 6
      });

      const target = this.lastUsedSwitchId ? this.nodeMap[this.lastUsedSwitchId] : null;
      if (target && target.type === 'switch') {
        target.lockTimer = this.level.empLockDuration;
        target.lockDuration = this.level.empLockDuration;
        this.empNoticeTimer = 1.8;
        this.empNoticeTarget = target.id;
        this._spawnSparks(target.x, target.y, 18, '#7ceaff');
        this._spawnPopup('EMP LOCKED', target.x, target.y - 24, '#7ceaff');
        this.waves.push({
          x: target.x,
          y: target.y,
          r: 8,
          maxR: 86,
          life: 0.52,
          maxLife: 0.52,
          color: 'rgba(126, 234, 255, 0.92)',
          lineWidth: 5.5
        });
        this.showToast('EMP LOCKED LAST VALVE', 1.6);
      } else {
        this.empNoticeTimer = 1.8;
        this.empNoticeTarget = null;
        this._spawnSparks(pylon.x, pylon.y + 18, 12, '#7ceaff');
        this._spawnPopup('EMP DISCHARGE', pylon.x, pylon.y - 12, '#7ceaff');
        this.showToast('EMP DISCHARGED', 1.2);
      }
    }

    _triggerFloodgateSurge(fg) {
      const cx = fg.crossing;
      this.sound.playFloodSurge();
      this.shake = Math.max(this.shake, 5.5);
      this.integrity = Math.max(0, this.integrity - (fg.integrityDamage || 8));
      this.damageFlash = 0.42;
      this._spawnSiltSplash(cx.x, cx.y, fg.ang, 22);
      this._spawnPopup(`SURGE · -${fg.integrityDamage || 8}%`, cx.x, cx.y - 30, '#ffc477');
      this._knockEngineerBack(fg);

      // Expanding murky wave showing surge throttling reach
      this.waves.push({
        x: cx.x,
        y: cx.y,
        r: 16,
        maxR: fg.throttleRadius,
        life: 0.68,
        maxLife: 0.68,
        color: 'rgba(148, 158, 102, 0.58)',
        lineWidth: 3.5
      });

      // Throttle nearby thermopiles
      let throttledCount = 0;
      for (const n of this.nodes) {
        if (n.type === 'pile' && !n.completed) {
          const d = dist(cx.x, cx.y, n.x, n.y);
          if (d <= fg.throttleRadius) {
            n.throttleTimer = Math.max(n.throttleTimer, fg.throttleDuration);
            n.throttleMax = Math.max(n.throttleMax, fg.throttleDuration);
            n.throttleFactor = Math.min(n.throttleFactor, fg.throttleFactor);
            n.siltCoat = 1.0;
            throttledCount++;
            this._spawnSiltSplash(n.x, n.y, Math.atan2(n.y - cx.y, n.x - cx.x), 8);
          }
        }
      }

      // Deposit slowly clearing/drifting silt slicks on the crossing and outgoing channels
      this._addOrRefreshSlick({
        x: cx.x,
        y: cx.y,
        baseX: cx.x,
        baseY: cx.y,
        radius: 38,
        strength: 1.0,
        duration: fg.siltDuration,
        nodeId: cx.id,
        edgeId: null,
        driftPhase: Math.random() * Math.PI * 2,
        driftX: Math.cos(fg.ang) * 9,
        driftY: Math.sin(fg.ang) * 9
      });

      for (const oe of cx.outEdges) {
        const pt = pointAlongEdge(oe, 0.38);
        this._addOrRefreshSlick({
          x: pt.x,
          y: pt.y,
          baseX: pt.x,
          baseY: pt.y,
          radius: 28,
          strength: 0.88,
          duration: fg.siltDuration * 0.92,
          nodeId: null,
          edgeId: oe.id,
          driftPhase: Math.random() * Math.PI * 2,
          driftX: Math.cos(pt.ang) * 7,
          driftY: Math.sin(pt.ang) * 7
        });
      }

      if (throttledCount > 0) {
        this.showToast(`GATE SURGE · INTEGRITY -${fg.integrityDamage || 8}% · PILES THROTTLED`, 1.8);
      } else {
        this.showToast(`GATE SURGE · INTEGRITY -${fg.integrityDamage || 8}%`, 1.6);
      }
    }

    _knockEngineerBack(fg) {
      const eng = this.engineer;
      const dx = fg.exitX - fg.gx;
      const dy = fg.exitY - fg.gy;
      const lengthSq = dx * dx + dy * dy;
      const projection = lengthSq > 0
        ? clamp(((eng.x - fg.gx) * dx + (eng.y - fg.gy) * dy) / lengthSq, 0, 1)
        : 0;
      const hitX = fg.gx + dx * projection;
      const hitY = fg.gy + dy * projection;
      let awayX = eng.x - hitX;
      let awayY = eng.y - hitY;
      const distance = Math.hypot(awayX, awayY);
      const radius = fg.knockbackRadius || 132;
      if (distance > radius) return false;
      if (distance < 1) {
        awayX = -dy;
        awayY = dx;
      }
      const directionLength = Math.hypot(awayX, awayY) || 1;
      const impulse = 430 * (1 - 0.3 * (distance / radius));
      eng.knockbackX = (awayX / directionLength) * impulse;
      eng.knockbackY = (awayY / directionLength) * impulse;
      eng.knockbackTimer = 0.38;
      eng.targetX = eng.x;
      eng.targetY = eng.y;
      eng.actionTimer = 0;
      this._spawnSiltSplash(eng.x, eng.y, Math.atan2(awayY, awayX), 16);
      this.waves.push({
        x: eng.x,
        y: eng.y,
        r: 6,
        maxR: 72,
        life: 0.42,
        maxLife: 0.42,
        color: 'rgba(255, 170, 82, 0.82)',
        lineWidth: 3.5
      });
      return true;
    }

    _addOrRefreshSlick(cfg) {
      const existing = this.slicks.find(
        (s) => (cfg.nodeId && s.nodeId === cfg.nodeId) || (cfg.edgeId && s.edgeId === cfg.edgeId)
      );
      if (existing) {
        existing.strength = Math.max(existing.strength, cfg.strength);
        existing.duration = Math.max(existing.duration, cfg.duration);
        existing.hitFlash = 0.2;
      } else {
        this.slicks.push({
          ...cfg,
          hitFlash: 0,
          seed: Math.floor(Math.random() * 9999)
        });
      }
    }

    _update(dt) {
      this.time += dt;

      // Ambient particles even on title screen
      if (Math.random() < dt * 14) {
        const src = this.nodes.find((n) => n.type === 'source' && Math.random() < 0.7) || this.nodes[0];
        if (src && src.type === 'source') {
          this.particles.push({
            x: src.x + (Math.random() - 0.5) * 26,
            y: src.y + (Math.random() - 0.5) * 26,
            vx: 25 + Math.random() * 35,
            vy: -18 - Math.random() * 30,
            r: 1.4 + Math.random() * 2,
            life: 0.7 + Math.random() * 0.5,
            maxLife: 1.2,
            color: Math.random() < 0.5 ? '#ffd480' : '#ff7b29',
            kind: 'ember'
          });
        }
      }

      // Smooth vane interpolation
      for (const n of this.nodes) {
        if (n.type === 'switch') {
          let diff = n.targetVaneAngle - n.vaneAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          n.vaneAngle += diff * (1 - Math.exp(-14 * dt));
          if (n.rejectShake > 0) n.rejectShake = Math.max(0, n.rejectShake - dt);
        }
        if (n.type === 'pile') {
          const power = n.flow * n.temp * (n.throttleTimer > 0 ? n.throttleFactor : 1);
          const targetSpeed = n.completed ? 4.2 : 0.6 + power * 7.5;
          n.rotorSpeed += (targetSpeed - n.rotorSpeed) * (1 - Math.exp(-5.5 * dt));
          n.rotorAngle += n.rotorSpeed * dt;
        }
      }

      // Engineer motion
      if (this.mode === 'playing') {
        const activeDirections = new Set(this.heldDirections);
        for (const direction of this.touchDirections.values()) activeDirections.add(direction);
        const moveX = Number(activeDirections.has('right')) - Number(activeDirections.has('left'));
        const moveY = Number(activeDirections.has('down')) - Number(activeDirections.has('up'));
        const moveLength = Math.hypot(moveX, moveY);
        const inSilt = this.slicks.some((s) => dist(this.engineer.x, this.engineer.y, s.x, s.y) <= s.radius);
        const moveSpeed = 260 * (inSilt ? 0.68 : 1);

        if (this.engineer.knockbackTimer > 0) {
          this.engineer.x = clamp(this.engineer.x + this.engineer.knockbackX * dt, 32, VW - 32);
          this.engineer.y = clamp(this.engineer.y + this.engineer.knockbackY * dt, 38, VH - 24);
          this.engineer.knockbackTimer = Math.max(0, this.engineer.knockbackTimer - dt);
          const drag = Math.exp(-5 * dt);
          this.engineer.knockbackX *= drag;
          this.engineer.knockbackY *= drag;
          this.engineer.targetX = this.engineer.x;
          this.engineer.targetY = this.engineer.y;
          this.engineer.moving = true;
          this.engineer.walkPhase += dt * 13;
          if (this.engineer.knockbackTimer === 0) {
            this.engineer.knockbackX = 0;
            this.engineer.knockbackY = 0;
          }
        } else if (moveLength > 0) {
          this.engineer.moving = true;
          this.engineer.x = clamp(this.engineer.x + (moveX / moveLength) * moveSpeed * dt, 32, VW - 32);
          this.engineer.y = clamp(this.engineer.y + (moveY / moveLength) * moveSpeed * dt, 38, VH - 24);
          this.engineer.targetX = this.engineer.x;
          this.engineer.targetY = this.engineer.y;
          if (moveX !== 0) this.engineer.facing = Math.sign(moveX);
          this.engineer.walkPhase += dt * 13;
        } else {
          const dx = this.engineer.targetX - this.engineer.x;
          const dy = this.engineer.targetY - this.engineer.y;
          const distance = Math.hypot(dx, dy);
          this.engineer.moving = distance > 2;
          if (this.engineer.moving) {
            const step = Math.min(distance, moveSpeed * dt);
            this.engineer.x += (dx / distance) * step;
            this.engineer.y += (dy / distance) * step;
            if (Math.abs(dx) > 2) this.engineer.facing = Math.sign(dx);
            this.engineer.walkPhase += dt * 13;
          } else {
            this.engineer.x = this.engineer.targetX;
            this.engineer.y = this.engineer.targetY;
          }
        }
        if (this.engineer.actionTimer > 0) {
          this.engineer.actionTimer = Math.max(0, this.engineer.actionTimer - dt);
        }
      }

      // Screen shake & EMP flash decay
      this.shake = Math.max(0, this.shake - dt * 18);
      this.empFlash = Math.max(0, this.empFlash - dt * 1.6);
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.4);

      // Toast decay
      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) this.toastEl.classList.add('hidden');
      }

      // Update waves & particles
      for (const w of this.waves) {
        w.life -= dt;
        const p = 1 - Math.max(0, w.life / w.maxLife);
        w.r = lerp(12, w.maxR, 1 - Math.pow(1 - p, 2.6));
      }
      this.waves = this.waves.filter((w) => w.life > 0);

      for (const p of this.particles) {
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'steam') {
          p.r += dt * 11;
          p.vx *= 0.94;
          p.vy *= 0.94;
        } else if (p.kind === 'silt') {
          p.vx *= 0.92;
          p.vy *= 0.92;
        } else if (p.kind === 'spark') {
          p.vy += 120 * dt;
        }
      }
      this.particles = this.particles.filter((p) => p.life > 0);
      for (const popup of this.popups) {
        popup.life -= dt;
        popup.y -= 24 * dt;
      }
      this.popups = this.popups.filter((popup) => popup.life > 0);

      // Always keep title screen alive visually, no timers/charges advancing
      if (this.mode !== 'playing') {
        if (this.mode === 'title') {
          this._solveFlow();
        }
        return;
      }

      if (this.pendingComplete) {
        this.completeDelay -= dt;
        for (const d of this.doors) {
          d.openAnim = Math.min(1, d.openAnim + dt * 2.2);
        }
        if (this.completeDelay <= 0) {
          this._showCompleteOverlay();
        }
        return;
      }

      // Active gameplay simulation
      this.elapsed += dt;
      if (this.empNoticeTimer > 0) this.empNoticeTimer = Math.max(0, this.empNoticeTimer - dt);
      if (this.dredgeCd > 0) this.dredgeCd = Math.max(0, this.dredgeCd - dt);

      const sourceNodes = this.nodes.filter((n) => n.type === 'source');
      for (const source of sourceNodes) {
        if (source.stokeCooldown > 0) source.stokeCooldown = Math.max(0, source.stokeCooldown - dt);
        source.temp = Math.max(0, source.temp - 0.0045 * dt);
        if (source.temp <= 0.001) source.temp = 0;
      }
      this._updateThermalPickup(dt);
      if (sourceNodes.length && sourceNodes.every((source) => source.temp <= 0.001)) {
        this._showThermalBlackout();
        return;
      }

      // Switch EMP lock timers
      for (const n of this.nodes) {
        if (n.type === 'switch' && n.lockTimer > 0) {
          n.lockTimer = Math.max(0, n.lockTimer - dt);
        }
      }

      // EMP countdown
      this.empTimer -= dt;
      if (this.levelIndex === 0 && this.empTimer <= 2.4) this._setTutorialStep(3);
      if (this.empTimer <= 1.6 && !this.empWarnPlayed) {
        this.empWarnPlayed = true;
        this.sound.playEmpCharge();
        this._spawnPopup('EMP IMMINENT', this.level.empPylon.x, this.level.empPylon.y - 30, '#7ceaff');
        this.showToast('EMP WARNING · LAST VALVE AT RISK', 1.4);
      }
      if (this.empTimer <= 0) {
        this._fireEmp();
      }

      // Floodgate lock cycles
      for (const fg of this.floodgates) {
        fg.timer -= dt;
        if (fg.state === 'idle' && fg.timer <= (fg.warningDuration || 2.2)) {
          fg.state = 'telegraph';
          if (!fg.warnPlayed) {
            fg.warnPlayed = true;
            this.sound.playFloodWarning();
            this._spawnPopup('FLOODGATE WARNING', fg.crossing.x, fg.crossing.y - 28, '#ffc477');
            this.showToast('FLOODGATE WARNING · CLEAR THE CROSSING', 1.5);
          }
        }
        if (
          this.levelIndex === 0 &&
          this.tutorialStep === 1 &&
          this.floodgates.some((fg) => fg.state === 'telegraph')
        ) {
          this._setTutorialStep(2);
        }
        if (fg.state === 'telegraph' && fg.timer <= 0) {
          fg.state = 'surge';
          fg.surgeProgress = 0;
          this._triggerFloodgateSurge(fg);
        }
        if (fg.state === 'surge') {
          fg.surgeProgress += dt / 0.85;
          if (fg.surgeProgress >= 1) {
            fg.state = 'drain';
            fg.surgeProgress = 0;
          }
        } else if (fg.state === 'drain') {
          fg.surgeProgress += dt / 0.5;
          if (fg.surgeProgress >= 1) {
            fg.state = 'idle';
            fg.timer = fg.interval;
            fg.warnPlayed = false;
          }
        }
      }

      // Update silt slick drift & slow natural clearing (+ accelerated hot-ember erosion)
      for (const s of this.slicks) {
        if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt);
        let heatErosion = 0;
        if (s.edgeId) {
          const e = this.edges.find((ed) => ed.id === s.edgeId);
          if (e) heatErosion = e.flow * e.temp * 0.045;
        } else if (s.nodeId) {
          const node = this.nodeMap[s.nodeId];
          if (node) heatErosion = node.flow * node.temp * 0.035;
        }
        const decay = 1 / (s.duration || 12);
        s.strength -= (decay + heatErosion) * dt;
        s.driftPhase += dt * 1.15;
        s.x = s.baseX + Math.sin(s.driftPhase) * s.driftX;
        s.y = s.baseY + Math.cos(s.driftPhase * 0.9) * s.driftY;
      }
      this.slicks = this.slicks.filter((s) => s.strength > 0.04);

      // Recompute thermal flow after silt/switch updates
      this._solveFlow();

      // Update thermopile charges & auxiliary doors
      let allDoorsOpen = true;
      for (const n of this.nodes) {
        if (n.type !== 'pile') continue;
        if (n.throttleTimer > 0) {
          n.throttleTimer = Math.max(0, n.throttleTimer - dt);
          n.siltCoat = clamp(n.throttleTimer / (n.throttleMax || 3.5), 0, 1);
          if (n.throttleTimer === 0) {
            n.throttleFactor = 1;
            n.siltCoat = 0;
          }
        }
        if (n.completed) {
          n.charge = n.capacity;
          continue;
        }

        const eff = n.throttleTimer > 0 ? n.throttleFactor : 1.0;
        const heatPower = n.flow * n.temp * eff * (1 + n.synergy * 0.18);
        if (heatPower > 0.05) {
          n.charge += this.level.chargeRate * heatPower * dt;
          if (Math.random() < dt * heatPower * 8) {
            this._spawnSparks(n.x, n.y, 1, n.throttleTimer > 0 ? '#a8b074' : '#ffcf6e');
          }
        } else {
          n.charge -= this.level.decayRate * dt;
        }
        n.charge = clamp(n.charge, 0, n.capacity);
      }

      for (const d of this.doors) {
        if (d.open) {
          d.openAnim = Math.min(1, d.openAnim + dt * 2.1);
          continue;
        }
        let sum = 0;
        for (const pid of d.piles) {
          sum += this.nodeMap[pid].charge / this.nodeMap[pid].capacity;
        }
        d.progress = sum / d.piles.length;
        if (d.progress >= 0.999) {
          d.progress = 1;
          d.open = true;
          this.sound.playDoorOpen();
          this._spawnPopup(`${d.label} OPEN`, 1138, d.y - 30, '#8cf5e8');
          this.shake = Math.max(this.shake, 5.2);
          for (const pid of d.piles) {
            const p = this.nodeMap[pid];
            p.completed = true;
            p.charge = p.capacity;
            p.throttleTimer = 0;
            p.siltCoat = 0;
            this._spawnSparks(p.x, p.y, 18, '#8cf5a8');
          }
          // Celebratory door steam burst
          for (let i = 0; i < 18; i++) {
            this.particles.push({
              x: 1142,
              y: d.y + (Math.random() - 0.5) * 44,
              vx: -35 - Math.random() * 90,
              vy: (Math.random() - 0.5) * 60,
              r: 5 + Math.random() * 6,
              life: 0.55 + Math.random() * 0.3,
              maxLife: 0.85,
              color: '#dcf7e2',
              kind: 'steam'
            });
          }
          this.showToast(`${d.label} LATCHED OPEN`, 1.8);
        } else {
          allDoorsOpen = false;
        }
      }

      if (allDoorsOpen && !this.pendingComplete) {
        this.pendingComplete = true;
        this.completeDelay = 1.15;
        const isFinal = this.levelIndex === window.HYDRA_LEVELS.length - 1;
        this.sound.playLevelComplete(isFinal);
      }

      this._updateHover();
      this._syncHud();
    }

    _syncHud() {
      this.hudLevelNum.textContent = `${this.levelIndex + 1}/${window.HYDRA_LEVELS.length}`;
      this.hudLevelName.textContent = this.level.name;
      this.hudClock.textContent = formatClock(this.elapsed);
      const integrityPct = Math.round(this.integrity);
      this.integrityEl.textContent = `${integrityPct}%`;
      this.integrityWidget.classList.toggle('warn', integrityPct <= 60 && integrityPct > 25);
      this.integrityWidget.classList.toggle('danger', integrityPct <= 25);
      this.integrityEl.classList.toggle('ok', integrityPct > 60);
      this.integrityEl.classList.toggle('warn-text', integrityPct <= 60);
      this.integrityFill.classList.toggle('ok-fill', integrityPct > 60);
      this.integrityFill.classList.toggle('warn-fill', integrityPct <= 60);
      this.integrityFill.style.width = `${integrityPct}%`;

      const empPct = clamp((1 - this.empTimer / this.level.empInterval) * 100, 0, 100);
      this.empFill.style.width = `${empPct}%`;
      this.empTimerEl.textContent = `${Math.max(0, this.empTimer).toFixed(1)}s`;
      this.empWidget.classList.toggle('warn', this.mode === 'playing' && this.empTimer <= 2.4);
      this.empTargetEl.textContent = this.lastUsedSwitchId ? this.lastUsedSwitchId.toUpperCase() : 'NONE';
      const lockedSwitch = this.nodes.find((n) => n.type === 'switch' && n.lockTimer > 0);
      this.empLockedEl.textContent = lockedSwitch
        ? `${lockedSwitch.id.toUpperCase()} · ${lockedSwitch.lockTimer.toFixed(1)}s`
        : '—';
      this.empPulsesEl.textContent = String(this.stats.emps);
      this.empCycleEl.textContent = `${Math.max(0, this.empTimer).toFixed(1)}s`;
      this._syncEmpStatus();

      const cooling = this.dredgeCd > 0.01;
      this.dredgeBadge.classList.toggle('cooling', cooling);
      this.dredgeLabel.textContent = cooling ? `${this.dredgeCd.toFixed(1)}s` : 'DREDGE';

      const sources = this.nodes.filter((n) => n.type === 'source');
      const averageHeat = sources.length
        ? sources.reduce((sum, source) => sum + source.temp, 0) / sources.length
        : 0;
      let activeCores = 0;
      for (const source of sources) {
        const row = this.coreRows.get(source.id);
        const heatPct = Math.round(source.temp * 100);
        if (row) {
          row.fill.style.width = `${heatPct}%`;
          row.temp.textContent = `${heatPct}%`;
          row.row.classList.toggle('cold', source.temp <= 0.001);
        }
        if (source.temp > 0.001) activeCores++;
      }
      this.coreCountBadgeEl.textContent = `${activeCores} ACTIVE`;
      const coolantTempC = this.level.coolantTempC || 0;
      const outlets = this.nodes.filter((node) => node.type === 'pile' && node.flow > 0.005);
      const outletFlow = outlets.reduce((sum, node) => sum + node.flow, 0);
      const outletHeat = outletFlow > 0
        ? outlets.reduce((sum, node) => sum + node.flow * node.temp, 0) / outletFlow
        : 0;
      const monitoredHeat = coolantTempC > 0 ? outletHeat : averageHeat;
      const waterTemp = coolantTempC + monitoredHeat * (1000 - coolantTempC);
      this.tempLabelEl.textContent = coolantTempC > 0 ? `WATER OUT · ${coolantTempC}°C IN` : 'T · TEMP';
      document.getElementById('hudTemp').textContent = `${Math.round(waterTemp)}°C`;
      document.getElementById('tempFill').style.width = `${Math.round(monitoredHeat * 100)}%`;
      const flow = this.edges.reduce((sum, edge) => sum + edge.flow, 0);
      document.getElementById('telFlow').textContent = `${flow.toFixed(1)} L/s`;
      document.getElementById('telSilt').textContent = `${Math.round(this.thermalWastePct)}%`;
      document.getElementById('telSurge').textContent =
        `${this.synergyHubs} / +${Math.round(this.synergyBonus * 100)}%`;
      document.getElementById('telValves').textContent = String(this.stats.switches);
      const liveEmbers = sources.filter((source) => source.temp > 0).length;
      const activeSurge = this.floodgates.find((gate) => gate.state === 'surge');
      const warnedGate = this.floodgates.find((gate) => gate.state === 'telegraph');
      let liveStatus = `SILT ${this.slicks.length} · ${liveEmbers}/${sources.length} EMBERS`;
      let statusAlert = false;
      if (this.mode === 'playing' && activeSurge) {
        liveStatus = 'FLOODGATE SURGE · MOVE CLEAR';
        statusAlert = true;
      } else if (this.mode === 'playing' && warnedGate) {
        liveStatus = 'FLOODGATE WARNING · MOVE CLEAR';
        statusAlert = true;
      } else if (this.mode === 'playing' && this.empTimer <= 2.4) {
        liveStatus = 'EMP IMMINENT · LAST VALVE AT RISK';
        statusAlert = true;
      } else if (this.mode === 'playing' && lockedSwitch) {
        liveStatus = `${lockedSwitch.id.toUpperCase()} EMP-LOCKED`;
        statusAlert = true;
      } else if (this.mode === 'playing' && integrityPct <= 60) {
        liveStatus = `INTEGRITY LOW · ${integrityPct}%`;
        statusAlert = true;
      } else if (this.mode === 'playing' && liveEmbers <= 1) {
        liveStatus = 'THERMAL BLACKOUT RISK · STOKE AN EMBER';
        statusAlert = true;
      }
      this.telStatusEl.textContent = liveStatus;
      this.telStatusEl.classList.toggle('alert', statusAlert);

      const doorProgress = this.doors.length
        ? this.doors.reduce((sum, door) => sum + door.progress, 0) / this.doors.length
        : 0;
      const doorProgressPct = Math.round(doorProgress * 100);
      this.doorChargePctEl.textContent = `${doorProgressPct}%`;
      this.doorChargeFillEl.style.width = `${doorProgressPct}%`;

      for (const d of this.doors) {
        const pip = this.doorPipsEl.querySelector(`[data-door="${d.id}"]`);
        if (!pip) continue;
        pip.classList.toggle('open', d.open);
        const fill = pip.querySelector('.door-pip-fill');
        fill.style.width = `${Math.round(d.progress * 100)}%`;
      }
      this._syncGuideRecommendation();
    }

    _getRecommendedAction() {
      if (this.mode !== 'playing') {
        return { node: null, text: 'Start a sector for live routing and hazard guidance.' };
      }

      if (this.empTimer <= 2.4) {
        return { node: null, text: 'EMP imminent: keep clear of the last-used valve until the pulse passes.' };
      }

      const warnedGate = this.floodgates.find((gate) => gate.state === 'telegraph');
      if (warnedGate) {
        return { node: warnedGate.crossing, text: 'Floodgate surge soon. Move away from the amber-striped crossing.' };
      }

      if (this.doors.length && this.doors.every((door) => door.open)) {
        const openDoors = this.doors.map((door) => door.label).join(' + ');
        return { node: null, text: `${openDoors} open; sector completion is processing.` };
      }

      if (this.levelIndex === 0) {
        const coldestEmber = this.nodes
          .filter((node) => node.type === 'source')
          .reduce((cold, source) => !cold || source.temp < cold.temp ? source : cold, null);
        if (coldestEmber && coldestEmber.temp < 0.35) {
          return {
            node: coldestEmber,
            text: `Stoke ${coldestEmber.id.toUpperCase()} with F or click it before it cools out.`
          };
        }

        const southPile = this.nodeMap.p2;
        const southValve = this.nodeMap.sw2;
        if (southPile && southPile.flow <= 0.05 && southValve && southValve.activeOut === 0) {
          if (southValve.lockTimer > 0) {
            return { node: null, text: `SW2 is EMP-locked for ${southValve.lockTimer.toFixed(1)}s; wait for its cage to clear.` };
          }
          return { node: southValve, text: 'Toggle SW2 to route the south ember into the idle thermopile.' };
        }

        const piles = this.nodes.filter((node) => node.type === 'pile' && !node.completed);
        const lowestPile = piles.reduce((lowest, pile) => !lowest || pile.charge < lowest.charge ? pile : lowest, null);
        if (lowestPile) {
          const charge = Math.round((lowestPile.charge / lowestPile.capacity) * 100);
          return {
            node: lowestPile,
            text: `Both branches need heat. Keep SW1/SW2 flowing; ${lowestPile.label} is at ${charge}%.`
          };
        }
      }

      if (this.levelIndex === 1) {
        const centralPile = this.nodeMap.p2;
        const centralSwitch = this.nodeMap.sw4;
        if (centralPile && centralPile.flow <= 0.05 && centralSwitch && centralSwitch.activeOut === 1) {
          if (centralSwitch.lockTimer > 0) {
            return {
              node: null,
              text: `SW4 is EMP-locked for ${centralSwitch.lockTimer.toFixed(1)}s; wait for its cage to clear.`
            };
          }
          return {
            node: centralSwitch,
            text: 'Toggle SW4 to route cross-linked heat through the central T2 hub.'
          };
        }
      }

      if (this.levelIndex === 2) {
        const lowerPile = this.nodeMap.p4;
        const lowerSwitch = this.nodeMap.sw5;
        if (lowerPile && lowerPile.flow <= 0.05 && lowerSwitch && lowerSwitch.activeOut === 1) {
          if (lowerSwitch.lockTimer > 0) {
            return {
              node: null,
              text: `SW5 is EMP-locked for ${lowerSwitch.lockTimer.toFixed(1)}s; wait for its cage to clear.`
            };
          }
          return {
            node: lowerSwitch,
            text: 'Toggle SW5 to send the lower branch through CX4 and charge T4.'
          };
        }
      }

      if (this.levelIndex === 3) {
        const lowerPile = this.nodeMap.p4;
        const lowerSwitch = this.nodeMap.sw6;
        if (lowerPile && lowerPile.flow <= 0.05 && lowerSwitch && lowerSwitch.activeOut === 1) {
          if (lowerSwitch.lockTimer > 0) {
            return {
              node: null,
              text: `SW6 is EMP-locked for ${lowerSwitch.lockTimer.toFixed(1)}s; wait for its cage to clear.`
            };
          }
          return {
            node: lowerSwitch,
            text: 'Toggle SW6 to route the south branch through CX4 and power A3.'
          };
        }
      }

      const nextSwitch = this.nodes.find((node) => node.type === 'switch' && node.lockTimer <= 0);
      return nextSwitch
        ? { node: nextSwitch, text: 'Check the lowest thermopile charge and route heat with an unlocked valve.' }
        : { node: null, text: 'Wait for a valve lock or hazard warning to clear.' };
    }

    _syncGuideRecommendation() {
      this.recommendedAction = this._getRecommendedAction();
      const targetOnRight = this.recommendedAction.node && this.recommendedAction.node.x > VW * 0.5;
      this.legendBar.classList.toggle('guide-left', Boolean(targetOnRight));
      if (this.guideRecommendationText && this.guideRecommendationText.textContent !== this.recommendedAction.text) {
        this.guideRecommendationText.textContent = this.recommendedAction.text;
      }
    }

    _syncEmpStatus() {
      const imminent = this.mode === 'playing' && this.empTimer <= 2.4;
      const lockActive = this.mode === 'playing' && !imminent && this.empNoticeTimer > 0;
      const showBanner = imminent || lockActive;
      this.empMonitorPanel.classList.toggle('warn', imminent);
      this.empMonitorPanel.classList.toggle('lock-active', lockActive);
      this.empPhaseBadge.classList.toggle('imminent', imminent);
      this.empPhaseBadge.classList.toggle('lock-active', lockActive);
      this.empPhaseBadge.textContent = imminent ? 'IMMINENT' : lockActive ? 'LOCK ACTIVE' : 'CHARGING';
      this.empWarningBanner.classList.toggle('hidden', !showBanner);
      this.empWarningBanner.classList.toggle('imminent', imminent);
      this.empWarningBanner.classList.toggle('lock-active', lockActive);
      if (!showBanner) return;

      const target = this.empNoticeTarget ? this.nodeMap[this.empNoticeTarget] : null;
      if (imminent) {
        this.empWarningMessage.textContent = this.lastUsedSwitchId
          ? `EMP DISCHARGE · ${this.lastUsedSwitchId.toUpperCase()} AT RISK`
          : 'EMP DISCHARGE · NO VALVE TARGET';
        this.empWarningCountdown.textContent = `${Math.max(0, this.empTimer).toFixed(1)}s`;
        this.empWarningFill.style.width = `${clamp((this.empTimer / 2.4) * 100, 0, 100)}%`;
      } else if (target && target.lockTimer > 0) {
        this.empWarningMessage.textContent = `SHOCK CAGE ACTIVE · ${target.id.toUpperCase()} LOCKED`;
        this.empWarningCountdown.textContent = `${target.lockTimer.toFixed(1)}s`;
        this.empWarningFill.style.width =
          `${clamp((target.lockTimer / (target.lockDuration || 1)) * 100, 0, 100)}%`;
      } else {
        this.empWarningMessage.textContent = 'EMP PULSE · NO VALVE TARGET';
        this.empWarningCountdown.textContent = `${this.empNoticeTimer.toFixed(1)}s`;
        this.empWarningFill.style.width = `${clamp((this.empNoticeTimer / 1.8) * 100, 0, 100)}%`;
      }
    }

    _setTutorialStep(step, force = false) {
      if (!force && step <= this.tutorialStep) return;
      this.tutorialStep = step;
      const hints = [
        'Move with arrows/WASD or the D-pad. Both valves currently route heat north; toggle either one to feed the south thermopile.',
        'Coolant enters at 18°C. Route heat to both piles; the A1 door opens when both thermopiles are fully charged.',
        'Floodgate preview: amber stripes mark the south crossing. Clear the lane before the 5-second countdown ends.',
        'Gentle EMP: the violet warning comes first, then briefly locks your last-used valve. This level’s lock lasts 2.5 seconds.'
      ];
      if (this.levelIndex !== 0 || this.mode !== 'playing' || step < 0 || step >= hints.length) {
        this.tutorialCoach.classList.add('hidden');
        return;
      }
      this.tutorialStepEl.textContent = `GUIDED HINT ${step + 1}/${hints.length}`;
      this.tutorialTextEl.textContent = hints[step];
      this.tutorialCoach.classList.remove('hidden');
    }

    _showCompleteOverlay() {
      this.mode = 'complete';
      this._clearMovementInput();
      this.touchDpad.classList.add('hidden');
      this.tutorialCoach.classList.add('hidden');
      const isFinal = this.levelIndex === window.HYDRA_LEVELS.length - 1;
      const par = this.level.parTime;
      const ratio = this.elapsed / par;
      const rank = ratio <= 0.85 ? 'S' : ratio <= 1.12 ? 'A' : ratio <= 1.45 ? 'B' : 'C';

      document.getElementById('completeEyebrow').textContent = isFinal
        ? 'ALL 4 SECTORS POWERED'
        : `SECTOR ${this.level.id} ONLINE`;
      document.getElementById('completeTitle').textContent = isFinal
        ? 'HYDRA FACILITY LIVE'
        : `${this.level.name} OPEN`;
      document.getElementById('completeRank').textContent = rank;
      document.getElementById('statTime').textContent = formatClock(this.elapsed);
      document.getElementById('statSwitches').textContent = String(this.stats.switches);
      document.getElementById('statEmps').textContent = String(this.stats.emps);
      document.getElementById('statSilt').textContent = String(this.stats.siltCleared);
      document.getElementById('btnNextLevel').textContent = isFinal ? 'PLAY AGAIN' : 'NEXT SECTOR';

      this.completeOverlay.classList.remove('hidden');
    }

    _showThermalBlackout() {
      this.thermalBlackout = true;
      this.mode = 'complete';
      this._clearMovementInput();
      this.touchDpad.classList.add('hidden');
      this.tutorialCoach.classList.add('hidden');
      for (const source of this.nodes) {
        if (source.type === 'source') source.temp = 0;
      }
      document.getElementById('completeEyebrow').textContent = 'THERMAL FAILURE';
      document.getElementById('completeTitle').textContent = 'THERMAL BLACKOUT';
      document.getElementById('completeRank').textContent = '0';
      document.getElementById('statTime').textContent = formatClock(this.elapsed);
      document.getElementById('statSwitches').textContent = String(this.stats.switches);
      document.getElementById('statEmps').textContent = String(this.stats.emps);
      document.getElementById('statSilt').textContent = String(this.stats.siltCleared);
      document.getElementById('btnNextLevel').textContent = 'RETRY SECTOR';
      document.getElementById('btnReplayLevel').textContent = 'REPLAY';
      this.sound.playLocked();
      this.completeOverlay.classList.remove('hidden');
    }

    /* ─────────────────── RENDERING ─────────────────── */
    _render() {
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      const cw = this.canvas.width / this.dpr;
      const ch = this.canvas.height / this.dpr;
      ctx.fillStyle = '#0e1416';
      ctx.fillRect(0, 0, cw, ch);

      // Apply aspect-fit transform + subtle camera shake
      const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 1.4 : 0;
      const sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 1.4 : 0;
      ctx.translate(this.offsetX + sx, this.offsetY + sy);
      ctx.scale(this.scale, this.scale);

      // 1. Cached basalt stone & bulkhead walls
      ctx.drawImage(this.bgCanvas, 0, 0);

      // 2. Floodgate culvert beds & drain grates (underneath aqueduct edges)
      this._drawFloodgateCulverts(ctx);

      // 3. Insulated power cables from thermopiles → auxiliary doors
      this._drawPowerConduits(ctx);

      // 4. Braided aqueduct stone trenches & flowing cooling ember heat
      this._drawAqueducts(ctx);

      // 5. Center baffle piers
      this._drawBafflePiers(ctx);

      // 6. Floodgate housings & active surging silt waves
      this._drawFloodgatesAndSurges(ctx);

      // 7. Slowly clearing drifting silt slicks
      this._drawSiltSlicks(ctx);

      // 8. Nodes (sources, merges, splits, crossings, switches, thermopiles)
      this._drawNodes(ctx);

      // 9. Eastern auxiliary bulkhead doors
      this._drawDoors(ctx);

      // 10. Maintenance gantry catwalk & live Engineer sprite
      this._drawGantryAndEngineer(ctx);

      // 11. Overhead EMP Pulse Pylon & telegraph tether arc
      this._drawEmpPylon(ctx);

      // 12. Expanding rings & particles
      this._drawEffects(ctx);

      // 13. Subtle cyan EMP flash overlay
      if (this.empFlash > 0.01) {
        ctx.fillStyle = `rgba(92, 225, 255, ${this.empFlash * 0.22})`;
        ctx.fillRect(0, 0, VW, VH);
      }
      if (this.damageFlash > 0.01) {
        ctx.fillStyle = `rgba(255, 88, 62, ${this.damageFlash * 0.18})`;
        ctx.fillRect(0, 0, VW, VH);
      }

      ctx.restore();
    }

    _drawBafflePiers(ctx) {
      for (const pier of this.level.bafflePiers || []) {
        const halfWidth = pier.width / 2;
        const halfHeight = pier.height / 2;
        ctx.save();
        ctx.translate(pier.x, pier.y);
        const stone = ctx.createLinearGradient(-halfWidth, 0, halfWidth, 0);
        stone.addColorStop(0, '#34413b');
        stone.addColorStop(0.5, '#58645a');
        stone.addColorStop(1, '#34413b');
        ctx.fillStyle = stone;
        ctx.strokeStyle = '#9aa79b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-halfWidth + 6, -halfHeight);
        ctx.lineTo(halfWidth - 6, -halfHeight);
        ctx.lineTo(halfWidth, -halfHeight + 7);
        ctx.lineTo(halfWidth, halfHeight - 7);
        ctx.lineTo(halfWidth - 6, halfHeight);
        ctx.lineTo(-halfWidth + 6, halfHeight);
        ctx.lineTo(-halfWidth, halfHeight - 7);
        ctx.lineTo(-halfWidth, -halfHeight + 7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(191, 201, 178, 0.38)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-halfWidth + 7, -halfHeight + 8);
        ctx.lineTo(halfWidth - 7, -halfHeight + 8);
        ctx.moveTo(-halfWidth + 7, halfHeight - 8);
        ctx.lineTo(halfWidth - 7, halfHeight - 8);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawPowerConduits(ctx) {
      for (const d of this.doors) {
        for (const pid of d.piles) {
          const p = this.nodeMap[pid];
          const x1 = p.x + 24;
          const y1 = p.y;
          const x2 = 1126;
          const y2 = d.y;
          const midX = (x1 + x2) * 0.5;

          ctx.save();
          ctx.lineCap = 'round';
          // Outer dark casing
          ctx.strokeStyle = '#191d1c';
          ctx.lineWidth = 11;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.bezierCurveTo(midX, y1, midX, y2, x2, y2);
          ctx.stroke();

          // Copper conduit jacket
          ctx.strokeStyle = d.open ? '#4fa86c' : '#6c583b';
          ctx.lineWidth = 6.5;
          ctx.stroke();

          // Live charge glow pulse along cable
          const ratio = p.charge / p.capacity;
          if (ratio > 0.03) {
            ctx.strokeStyle = d.open ? '#8cf5a8' : tempColor(0.55 + ratio * 0.45, 0.9);
            ctx.lineWidth = 3.2;
            ctx.setLineDash([12, 10]);
            ctx.lineDashOffset = -this.time * (d.open ? 90 : 35 + ratio * 65);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          ctx.restore();
        }
      }
    }

    _drawFloodgateCulverts(ctx) {
      for (const fg of this.floodgates) {
        const cx = fg.crossing;
        ctx.save();
        // Culvert channel from gate across crossing to drain grate
        ctx.lineCap = 'butt';
        ctx.strokeStyle = 'rgba(8, 12, 12, 0.65)';
        ctx.lineWidth = 38;
        ctx.beginPath();
        ctx.moveTo(fg.gx, fg.gy);
        ctx.lineTo(fg.exitX, fg.exitY);
        ctx.stroke();

        ctx.strokeStyle = '#252d26';
        ctx.lineWidth = 30;
        ctx.stroke();

        // Dark recessed drain floor
        ctx.strokeStyle = '#141a16';
        ctx.lineWidth = 22;
        ctx.stroke();

        // Drain grate at exit end
        ctx.translate(fg.exitX, fg.exitY);
        ctx.rotate(fg.ang);
        ctx.fillStyle = '#272c27';
        ctx.strokeStyle = '#626752';
        ctx.lineWidth = 2;
        ctx.fillRect(-10, -17, 18, 34);
        ctx.strokeRect(-10, -17, 18, 34);
        ctx.strokeStyle = '#101411';
        ctx.lineWidth = 2;
        for (let gy = -12; gy <= 12; gy += 6) {
          ctx.beginPath();
          ctx.moveTo(-8, gy);
          ctx.lineTo(6, gy);
          ctx.stroke();
        }
        ctx.restore();

        // Telegraph chevrons pointing across crossing
        if (fg.state === 'telegraph') {
          const pulse = 0.55 + 0.45 * Math.sin(this.time * 18);
          ctx.save();
          ctx.translate(fg.gx, fg.gy);
          ctx.rotate(fg.ang);
          ctx.strokeStyle = `rgba(216, 224, 130, ${pulse})`;
          ctx.lineWidth = 3;
          const offset = (this.time * 120) % 28;
          for (let s = offset + 18; s < fg.surgeLen - 16; s += 28) {
            ctx.beginPath();
            ctx.moveTo(s - 6, -9);
            ctx.lineTo(s + 4, 0);
            ctx.lineTo(s - 6, 9);
            ctx.stroke();
          }
          ctx.restore();

          // Subtle ring showing throttle radius
          ctx.save();
          ctx.strokeStyle = `rgba(176, 186, 108, ${0.14 + pulse * 0.16})`;
          ctx.lineWidth = 1.6;
          ctx.setLineDash([8, 10]);
          ctx.beginPath();
          ctx.arc(cx.x, cx.y, fg.throttleRadius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    _drawAqueducts(ctx) {
      // Pass 1: stone outer trench walls (so all intersections fuse cleanly!)
      for (const e of this.edges) {
        const a = this.nodeMap[e.from];
        const b = this.nodeMap[e.to];
        ctx.save();
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(e.cx, e.cy, b.x, b.y);
        // Drop shadow
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.52)';
        ctx.lineWidth = 34;
        ctx.stroke();
        // Slate blocks form the raised aqueduct banks.
        ctx.strokeStyle = '#31494c';
        ctx.lineWidth = 27;
        ctx.stroke();
        // Inner bevel lip
        ctx.strokeStyle = '#5c7b7c';
        ctx.lineWidth = 23;
        ctx.stroke();

        ctx.restore();
      }

      ctx.save();
      ctx.beginPath();
      for (const e of this.edges) {
        const stride = Math.max(1, Math.round(76 * (e.pts.length - 1) / e.length));
        for (let i = stride; i < e.pts.length - stride; i += stride) {
          const pt = e.pts[i];
          const nx = Math.sin(pt.ang) * 10;
          const ny = Math.cos(pt.ang) * 10;
          ctx.moveTo(pt.x - nx, pt.y + ny);
          ctx.lineTo(pt.x + nx, pt.y - ny);
        }
      }
      ctx.strokeStyle = 'rgba(8, 18, 20, 0.58)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();

      // Pass 2: dark wet channel bed
      for (const e of this.edges) {
        const a = this.nodeMap[e.from];
        const b = this.nodeMap[e.to];
        ctx.save();
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(e.cx, e.cy, b.x, b.y);
        ctx.strokeStyle = '#102126';
        ctx.lineWidth = 17.5;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(115, 177, 174, 0.14)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Inactive branch subtle dashed guide so routing reads cleanly
        if (!e.active) {
          ctx.strokeStyle = 'rgba(130, 146, 148, 0.16)';
          ctx.lineWidth = 3;
          ctx.setLineDash([7, 9]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.restore();
      }

      // Pass 3: glowing cooling ember liquid stream!
      for (const e of this.edges) {
        if (e.flow <= 0.015) continue;
        const a = this.nodeMap[e.from];
        const b = this.nodeMap[e.to];
        const startTemp = clamp(a.temp, 0, 1);
        const endTemp = clamp(e.temp, 0, 1);
        const width = clamp(6 + e.flow * 10.5, 5.5, 16);

        ctx.save();
        ctx.lineCap = 'round';
        const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
        grad.addColorStop(0, tempColor(startTemp, 0.96));
        grad.addColorStop(1, tempColor(endTemp, 0.95));

        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(e.cx, e.cy, b.x, b.y);

        // Soft molten bloom
        ctx.strokeStyle = tempColor((startTemp + endTemp) * 0.5, 0.25);
        ctx.lineWidth = width + 9;
        ctx.stroke();

        // Main fluid ribbon
        ctx.strokeStyle = grad;
        ctx.lineWidth = width;
        ctx.stroke();

        // Fine reflected streaks make the stream read as moving water.
        const coreGrad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
        coreGrad.addColorStop(0, tempCoreColor(startTemp, 0.85));
        coreGrad.addColorStop(1, tempCoreColor(endTemp, 0.65));
        ctx.strokeStyle = coreGrad;
        ctx.lineWidth = Math.max(2.2, width * 0.38);
        ctx.stroke();

        ctx.strokeStyle = tempCoreColor((startTemp + endTemp) * 0.5, 0.42);
        ctx.lineWidth = Math.max(1.2, width * 0.16);
        ctx.setLineDash([5, 13]);
        ctx.lineDashOffset = -this.time * (38 + e.flow * 58);
        ctx.stroke();
        ctx.setLineDash([]);

        // Small surface glints travel with the channel flow.
        const speed = 78 + e.flow * 115;
        const spacing = 72;
        const count = Math.max(2, Math.floor(e.length / spacing));
        for (let i = 0; i < count; i++) {
          const frac = ((this.time * speed / e.length) + i / count + e.pulsePhase) % 1;
          const pt = pointAlongEdge(e, frac);
          const localT = lerp(startTemp, endTemp, frac);
          ctx.fillStyle = tempCoreColor(localT, 0.86);
          ctx.beginPath();
          ctx.ellipse(pt.x, pt.y, 4.5 + e.flow * 2.5, 2.3 + e.flow * 1.1, pt.ang, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    _drawFloodgatesAndSurges(ctx) {
      for (const fg of this.floodgates) {
        const pressure = fg.state === 'idle'
          ? clamp(1 - fg.timer / fg.interval, 0, 1)
          : 1;
        const rattle = fg.state === 'telegraph' ? (Math.random() - 0.5) * 3 : 0;

        if (fg.state === 'telegraph') {
          const cx = fg.crossing;
          const pulse = 0.55 + 0.45 * Math.sin(this.time * 18);
          ctx.save();
          ctx.lineCap = 'round';
          for (let ring = 0; ring < 3; ring++) {
            const radius = 30 + ring * 18 + Math.sin(this.time * 11 + ring) * 3;
            const start = this.time * 2.2 + ring * 1.7;
            ctx.strokeStyle = `rgba(255, 158, 70, ${0.38 + pulse * 0.3})`;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(cx.x, cx.y, radius, start, start + Math.PI * 0.9);
            ctx.stroke();
          }
          for (let spoke = 0; spoke < 8; spoke++) {
            const angle = (spoke / 8) * Math.PI * 2 + this.time * 0.42;
            const jitter = Math.sin(this.time * 22 + spoke * 2.4) * 5;
            ctx.strokeStyle = `rgba(255, 191, 100, ${0.32 + pulse * 0.42})`;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(cx.x + Math.cos(angle) * 20, cx.y + Math.sin(angle) * 20);
            ctx.lineTo(cx.x + Math.cos(angle + 0.08) * (34 + jitter), cx.y + Math.sin(angle + 0.08) * (34 + jitter));
            ctx.lineTo(cx.x + Math.cos(angle - 0.06) * (48 + jitter), cx.y + Math.sin(angle - 0.06) * (48 + jitter));
            ctx.stroke();
          }
          ctx.fillStyle = 'rgba(24, 20, 14, 0.9)';
          ctx.beginPath();
          ctx.roundRect(cx.x - 47, cx.y + 52, 94, 18, 5);
          ctx.fill();
          ctx.fillStyle = '#ffd28a';
          ctx.font = '800 9px "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`SURGE IN ${Math.max(0, fg.timer).toFixed(1)}s`, cx.x, cx.y + 61);
          ctx.restore();
        }

        // Active surging silt torrent across crossing
        if (fg.state === 'surge' || fg.state === 'drain') {
          const headFrac = fg.state === 'surge' ? clamp(fg.surgeProgress * 1.35, 0, 1) : 1;
          const tailFrac = fg.state === 'drain' ? clamp(fg.surgeProgress, 0, 1) : 0;
          const x1 = lerp(fg.gx, fg.exitX, tailFrac);
          const y1 = lerp(fg.gy, fg.exitY, tailFrac);
          const x2 = lerp(fg.gx, fg.exitX, headFrac);
          const y2 = lerp(fg.gy, fg.exitY, headFrac);

          ctx.save();
          ctx.lineCap = 'round';
          ctx.strokeStyle = 'rgba(84, 92, 58, 0.92)';
          ctx.lineWidth = 30;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(156, 162, 108, 0.72)';
          ctx.lineWidth = 14;
          ctx.setLineDash([14, 10]);
          ctx.lineDashOffset = -this.time * 240;
          ctx.stroke();
          ctx.setLineDash([]);

          // Frothy leading wave crest
          if (fg.state === 'surge') {
            ctx.fillStyle = 'rgba(202, 206, 152, 0.85)';
            ctx.beginPath();
            ctx.arc(x2, y2, 15, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // Gate housing block
        ctx.save();
        ctx.translate(fg.gx + rattle, fg.gy);
        ctx.rotate(fg.ang);

        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(-16, -24, 30, 50);

        ctx.fillStyle = '#363d34';
        ctx.strokeStyle = fg.state === 'telegraph' ? '#e6ef8b' : '#858a66';
        ctx.lineWidth = fg.state === 'telegraph' ? 2.6 : 1.8;
        ctx.fillRect(-15, -23, 28, 46);
        ctx.strokeRect(-15, -23, 28, 46);

        // Amber-black hazard rails mark the silt lock before it releases.
        const stripePulse = fg.state === 'telegraph' || fg.state === 'surge'
          ? 0.72 + 0.25 * Math.sin(this.time * 20)
          : 0.42;
        ctx.fillStyle = '#171a15';
        ctx.fillRect(-15, -23, 5, 46);
        ctx.fillRect(8, -23, 5, 46);
        ctx.save();
        ctx.beginPath();
        ctx.rect(-15, -23, 5, 46);
        ctx.rect(8, -23, 5, 46);
        ctx.clip();
        ctx.strokeStyle = `rgba(255, 163, 62, ${stripePulse})`;
        ctx.lineWidth = 3.2;
        for (let stripe = -28; stripe < 32; stripe += 10) {
          ctx.beginPath();
          ctx.moveTo(-20, stripe);
          ctx.lineTo(18, stripe + 22);
          ctx.stroke();
        }
        ctx.restore();

        // Rising olive-ochre silt pressure meter inside gate
        const barH = 36 * pressure;
        ctx.fillStyle = '#181c16';
        ctx.fillRect(-9, -18, 9, 36);
        ctx.fillStyle = fg.state === 'telegraph' ? '#d9e07a' : '#7f8c56';
        ctx.fillRect(-9, 18 - barH, 9, barH);

        // Iron slatted bars
        ctx.strokeStyle = '#20261e';
        ctx.lineWidth = 2;
        for (let sy = -14; sy <= 14; sy += 7) {
          ctx.beginPath();
          ctx.moveTo(2, sy);
          ctx.lineTo(12, sy);
          ctx.stroke();
        }

        // Directional notch chevron
        ctx.fillStyle = fg.state === 'telegraph' ? '#eef59a' : '#b2b886';
        ctx.beginPath();
        ctx.moveTo(15, -7);
        ctx.lineTo(22, 0);
        ctx.lineTo(15, 7);
        ctx.closePath();
        ctx.fill();

        if (fg.state === 'telegraph') {
          ctx.fillStyle = `rgba(255, 193, 104, ${stripePulse})`;
          ctx.font = '900 7px "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('LOCK', -1, 32);
        }

        ctx.restore();
      }
    }

    _drawSiltSlicks(ctx) {
      for (const s of this.slicks) {
        const alpha = clamp(0.28 + s.strength * 0.65, 0, 0.94);
        const isHover = this.hover && this.hover.kind === 'slick' && this.hover.ref === s;
        ctx.save();
        ctx.translate(s.x, s.y);

        // Organic undulating silt blob
        const r = s.radius * (0.72 + s.strength * 0.34);
        ctx.fillStyle = `rgba(74, 82, 52, ${alpha})`;
        ctx.beginPath();
        const lobes = 9;
        for (let i = 0; i <= lobes; i++) {
          const a = (i / lobes) * Math.PI * 2;
          const wob = 1 + 0.14 * Math.sin(a * 3 + s.driftPhase + s.seed);
          const px = Math.cos(a) * r * wob;
          const py = Math.sin(a) * r * wob * 0.88;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();

        // Lighter inner sediment contour
        ctx.fillStyle = `rgba(128, 134, 84, ${alpha * 0.65})`;
        ctx.beginPath();
        ctx.ellipse(-r * 0.14, -r * 0.1, r * 0.56, r * 0.42, 0.4, 0, Math.PI * 2);
        ctx.fill();

        // Hit flash when steam-dredged
        if (s.hitFlash > 0) {
          ctx.strokeStyle = `rgba(235, 250, 235, ${s.hitFlash * 4})`;
          ctx.lineWidth = 3;
          ctx.stroke();
        }

        // Hover dredge reticle + micro hint
        if (isHover) {
          ctx.strokeStyle = this.dredgeCd <= 0 ? '#e3f79e' : 'rgba(200,210,160,0.45)';
          ctx.lineWidth = 2.2;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.arc(0, 0, r + 6, this.time * 2, this.time * 2 + Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          if (this.dredgeCd <= 0) {
            ctx.fillStyle = 'rgba(14, 20, 16, 0.9)';
            ctx.beginPath();
            ctx.roundRect(-29, -r - 24, 58, 15, 4);
            ctx.fill();
            ctx.fillStyle = '#e7f5a3';
            ctx.font = '800 9px "Segoe UI", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('DREDGE', 0, -r - 16.5);
          }
        }

        // Subtle clearing progress arc around silt
        ctx.strokeStyle = `rgba(196, 206, 138, ${alpha * 0.55})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.72, -Math.PI / 2, -Math.PI / 2 + s.strength * Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(15, 19, 14, 0.84)';
        ctx.beginPath();
        ctx.roundRect(-25, r * 0.62, 50, 14, 4);
        ctx.fill();
        ctx.fillStyle = '#e2d99c';
        ctx.font = '800 8px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('SLOW · 0.68x', 0, r * 0.62 + 7);

        ctx.restore();
      }
    }

    _drawNodes(ctx) {
      this._drawRecommendedAction(ctx);
      for (const n of this.nodes) {
        if (n.type === 'source') this._drawSourceNode(ctx, n);
        else if (n.type === 'split' || n.type === 'merge') this._drawJunctionNode(ctx, n);
        else if (n.type === 'crossing') this._drawCrossingNode(ctx, n);
        else if (n.type === 'switch') this._drawSwitchNode(ctx, n);
        else if (n.type === 'pile') this._drawPileNode(ctx, n);
      }
    }

    _drawRecommendedAction(ctx) {
      if (
        this.mode !== 'playing' ||
        this.legendBar.classList.contains('hidden') ||
        !this.recommendedAction ||
        !this.recommendedAction.node
      ) {
        return;
      }

      const target = this.recommendedAction.node;
      const radius = target.type === 'pile' ? 43 : target.type === 'crossing' ? 42 : 39;
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 5);
      ctx.save();
      ctx.strokeStyle = `rgba(109, 229, 219, ${0.62 + pulse * 0.36})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(target.x, target.y, radius + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#bffff0';
      ctx.font = '900 8px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('NEXT', target.x, target.y - radius - 7);
      ctx.restore();
    }

    _drawSourceNode(ctx, n) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 4.5);
      ctx.save();
      ctx.translate(n.x, n.y);

      // Ambient furnace glow
      const g = ctx.createRadialGradient(0, 0, 8, 0, 0, 56 + pulse * 8);
      g.addColorStop(0, 'rgba(255, 190, 92, 0.55)');
      g.addColorStop(0.5, 'rgba(255, 110, 30, 0.2)');
      g.addColorStop(1, 'rgba(255, 100, 20, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 62, 0, Math.PI * 2);
      ctx.fill();

      // Masonry intake basin
      ctx.fillStyle = '#3b3024';
      ctx.strokeStyle = '#c29656';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, 31, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Molten pool
      const pool = ctx.createRadialGradient(-4, -4, 3, 0, 0, 24);
      pool.addColorStop(0, '#fff7d4');
      pool.addColorStop(0.45, '#ff9d2e');
      pool.addColorStop(1, '#a93415');
      ctx.fillStyle = pool;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();

      // Slow faceted ember core within the molten intake pool.
      ctx.save();
      ctx.rotate(this.time * 0.28);
      const core = ctx.createRadialGradient(-2, -3, 1, 0, 0, 13);
      core.addColorStop(0, '#fff6cf');
      core.addColorStop(0.52, '#ffb34e');
      core.addColorStop(1, '#db5421');
      ctx.fillStyle = core;
      ctx.strokeStyle = 'rgba(255, 229, 164, 0.82)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const x = Math.cos(angle) * 12;
        const y = Math.sin(angle) * 12;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Rippling convection rings
      ctx.strokeStyle = `rgba(255, 248, 210, ${0.45 + pulse * 0.35})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 9 + ((this.time * 18) % 12), 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 142, 57, ${0.24 + pulse * 0.18})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 17 + ((this.time * 12 + 6) % 10), 0, Math.PI * 2);
      ctx.stroke();

      // Tiny crisp label beneath
      ctx.fillStyle = 'rgba(243, 234, 216, 0.8)';
      ctx.font = '700 10px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(n.label, 0, 46);
      ctx.restore();
    }

    _drawJunctionNode(ctx, n) {
      ctx.save();
      ctx.translate(n.x, n.y);
      ctx.fillStyle = '#5c4a36';
      ctx.strokeStyle = '#b49260';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, n.type === 'merge' ? 16 : 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = n.flow > 0.03 ? tempColor(n.temp, 0.95) : '#182124';
      ctx.beginPath();
      ctx.arc(0, 0, n.type === 'merge' ? 10 : 8.5, 0, Math.PI * 2);
      ctx.fill();

      const activeInlets = n.inEdges.filter((e) => e.flow > 0.05);
      if (n.type === 'merge' && activeInlets.length >= 2) {
        ctx.strokeStyle = '#80ddd4';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 19, 0, Math.PI * 2);
        ctx.stroke();

        for (const edge of activeInlets) {
          const pt = pointAlongEdge(edge, 0.8);
          ctx.save();
          ctx.translate(pt.x - n.x, pt.y - n.y);
          ctx.rotate(pt.ang);
          ctx.strokeStyle = tempCoreColor(edge.temp, 0.88);
          ctx.lineWidth = 2.2;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(-7, -5);
          ctx.lineTo(0, 0);
          ctx.lineTo(-7, 5);
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
    }

    _drawCrossingNode(ctx, n) {
      ctx.save();
      ctx.translate(n.x, n.y);

      // Stone diamond basin
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.moveTo(0, -31);
      ctx.lineTo(31, 3);
      ctx.lineTo(0, 35);
      ctx.lineTo(-31, 3);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#483e32';
      ctx.strokeStyle = '#b8945e';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(0, -30);
      ctx.lineTo(30, 0);
      ctx.lineTo(0, 30);
      ctx.lineTo(-30, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner swirling diamond pool
      ctx.fillStyle = n.flow > 0.03 ? tempColor(n.temp, 0.9) : '#192226';
      ctx.beginPath();
      ctx.moveTo(0, -20);
      ctx.lineTo(20, 0);
      ctx.lineTo(0, 20);
      ctx.lineTo(-20, 0);
      ctx.closePath();
      ctx.fill();

      if (n.flow > 0.05) {
        ctx.strokeStyle = tempCoreColor(n.temp, 0.7);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 8, this.time * 4, this.time * 4 + Math.PI * 1.4);
        ctx.stroke();
      }

      // Short ashlar bridge deck crosses above the meeting channels.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.fillRect(-22, -5, 44, 14);
      ctx.fillStyle = '#355052';
      ctx.fillRect(-22, -8, 44, 12);
      ctx.strokeStyle = '#759391';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-22, -8, 44, 12);
      ctx.strokeStyle = 'rgba(11, 25, 27, 0.72)';
      ctx.lineWidth = 1;
      for (const x of [-8, 7]) {
        ctx.beginPath();
        ctx.moveTo(x, -7);
        ctx.lineTo(x, 3);
        ctx.stroke();
      }

      // Corner stone bollards
      ctx.fillStyle = '#86b9b1';
      for (const [bx, by] of [[0, -25], [25, 0], [0, 25], [-25, 0]]) {
        ctx.beginPath();
        ctx.arc(bx, by, 2.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawSwitchNode(ctx, n) {
      const isHover = this.hover && this.hover.kind === 'switch' && this.hover.ref === n;
      const isLocked = n.lockTimer > 0;
      const isEmpTarget = this.lastUsedSwitchId === n.id && !isLocked && this.mode === 'playing';
      const shakeX = n.rejectShake > 0 ? Math.sin(this.time * 65) * 4.5 * (n.rejectShake / 0.28) : 0;

      ctx.save();
      ctx.translate(n.x + shakeX, n.y);

      ctx.fillStyle = 'rgba(9, 20, 23, 0.94)';
      ctx.strokeStyle = 'rgba(164, 226, 220, 0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(17, -34, 18, 14, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d9fff8';
      ctx.font = '800 9px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(n.hotkeyIndex), 26, -27);

      // EMP Target Bracket ("NEXT LOCK" indicator)
      if (isEmpTarget) {
        const warn = this.empTimer <= 2.4;
        ctx.save();
        ctx.strokeStyle = warn ? '#7df2ff' : 'rgba(92, 225, 255, 0.58)';
        ctx.lineWidth = warn ? 2.6 : 1.8;
        ctx.rotate(this.time * (warn ? 1.8 : 0.45));
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.arc(0, 0, 35, -0.35, 0.35);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Hover ring
      if (isHover && !isLocked) {
        ctx.strokeStyle = '#ffe59c';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 31, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Base shadow & brass valve housing
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      ctx.beginPath();
      ctx.arc(2, 4, 25, 0, Math.PI * 2);
      ctx.fill();

      const rimGrad = ctx.createRadialGradient(-6, -6, 3, 0, 0, 26);
      rimGrad.addColorStop(0, isLocked ? '#8cb8cc' : '#e6be75');
      rimGrad.addColorStop(0.7, isLocked ? '#3c5a6c' : '#966d34');
      rimGrad.addColorStop(1, isLocked ? '#1c2b36' : '#4a3418');
      ctx.fillStyle = rimGrad;
      ctx.beginPath();
      ctx.arc(0, 0, 25, 0, Math.PI * 2);
      ctx.fill();

      // Inner dark sluice chamber
      ctx.fillStyle = isLocked ? '#12222c' : '#1b2427';
      ctx.beginPath();
      ctx.arc(0, 0, 18.5, 0, Math.PI * 2);
      ctx.fill();

      // Ember glow inside active chamber
      if (n.flow > 0.03 && !isLocked) {
        ctx.fillStyle = tempColor(n.temp, 0.42);
        ctx.beginPath();
        ctx.arc(0, 0, 17, 0, Math.PI * 2);
        ctx.fill();
      }

      // Linked inlet and outlet ports show which branch the vane is feeding.
      for (const edge of n.inEdges.concat(n.outEdges)) {
        const otherId = edge.from === n.id ? edge.to : edge.from;
        const other = this.nodeMap[otherId];
        const angle = Math.atan2(other.y - n.y, other.x - n.x);
        const active = edge.active && edge.flow > 0.015;
        ctx.save();
        ctx.rotate(angle);
        ctx.strokeStyle = active ? tempCoreColor(edge.temp, 0.86) : 'rgba(126, 157, 157, 0.42)';
        ctx.lineWidth = active ? 2.4 : 1.5;
        ctx.beginPath();
        ctx.moveTo(15, 0);
        ctx.lineTo(24, 0);
        ctx.stroke();
        ctx.fillStyle = active ? tempColor(edge.temp, 0.95) : '#26393b';
        ctx.beginPath();
        ctx.roundRect(21, -3.2, 6, 6.4, 2);
        ctx.fill();
        ctx.restore();
      }

      // Directional brass diverter vane arrow
      ctx.save();
      ctx.rotate(n.vaneAngle);
      ctx.fillStyle = isLocked ? '#6098b5' : (n.flow > 0.03 ? '#fff0c2' : '#f0c678');
      ctx.strokeStyle = '#30220f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-11, -5.5);
      ctx.lineTo(3, -5.5);
      ctx.lineTo(3, -10.5);
      ctx.lineTo(16.5, 0);
      ctx.lineTo(3, 10.5);
      ctx.lineTo(3, 5.5);
      ctx.lineTo(-11, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Locked magnetic clamp X + countdown ring
      if (isLocked) {
        const frac = clamp(n.lockTimer / (n.lockDuration || 6), 0, 1);
        const cagePulse = 0.62 + 0.3 * Math.sin(this.time * 24);
        ctx.save();
        ctx.fillStyle = `rgba(92, 225, 255, ${0.08 + cagePulse * 0.06})`;
        ctx.beginPath();
        ctx.arc(0, 0, 43, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(this.time * 0.8);
        ctx.strokeStyle = `rgba(126, 234, 255, ${cagePulse})`;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([7, 3]);
        ctx.lineDashOffset = -this.time * 24;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const angle = (i / 6) * Math.PI * 2;
          const x = Math.cos(angle) * 42;
          const y = Math.sin(angle) * 42;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const angle = (i / 6) * Math.PI * 2;
          ctx.moveTo(Math.cos(angle) * 31, Math.sin(angle) * 31);
          ctx.lineTo(Math.cos(angle) * 42, Math.sin(angle) * 42);
        }
        ctx.stroke();

        ctx.strokeStyle = `rgba(205, 250, 255, ${0.6 + cagePulse * 0.35})`;
        ctx.lineWidth = 1.8;
        for (let i = 0; i < 3; i++) {
          const angle = this.time * 7 + i * (Math.PI * 2 / 3);
          ctx.beginPath();
          ctx.moveTo(Math.cos(angle) * 15, Math.sin(angle) * 15);
          ctx.lineTo(Math.cos(angle + 0.18) * 21, Math.sin(angle + 0.18) * 21);
          ctx.lineTo(Math.cos(angle - 0.12) * 28, Math.sin(angle - 0.12) * 28);
          ctx.lineTo(Math.cos(angle + 0.08) * 36, Math.sin(angle + 0.08) * 36);
          ctx.lineTo(Math.cos(angle) * 42, Math.sin(angle) * 42);
          ctx.stroke();
        }
        ctx.restore();

        ctx.strokeStyle = 'rgba(92, 225, 255, 0.25)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(0, 0, 29, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#5ce1ff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 29, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
        ctx.stroke();

        // Diagonal electric clamp bars
        ctx.strokeStyle = 'rgba(124, 240, 255, 0.9)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-14, -14);
        ctx.lineTo(14, 14);
        ctx.moveTo(14, -14);
        ctx.lineTo(-14, 14);
        ctx.stroke();

        // Tiny lock timer number
        ctx.fillStyle = '#0e1920';
        ctx.beginPath();
        ctx.roundRect(-15, 19, 30, 15, 4);
        ctx.fill();
        ctx.fillStyle = '#8ef0ff';
        ctx.font = '800 10px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${n.lockTimer.toFixed(1)}`, 0, 26.5);
      }

      ctx.restore();
    }

    _drawPileNode(ctx, n) {
      const ratio = n.charge / n.capacity;
      const isThrottled = n.throttleTimer > 0 && !n.completed;
      const isHover = this.hover && this.hover.kind === 'pile' && this.hover.ref === n;

      ctx.save();
      ctx.translate(n.x, n.y);

      // Ambient glow when charging or complete
      if (n.completed || n.flow > 0.05) {
        const g = ctx.createRadialGradient(0, 0, 14, 0, 0, 48);
        if (n.completed) {
          g.addColorStop(0, 'rgba(123, 226, 151, 0.48)');
          g.addColorStop(1, 'rgba(123, 226, 151, 0)');
        } else {
          g.addColorStop(0, tempColor(n.temp, 0.35));
          g.addColorStop(1, tempColor(n.temp, 0));
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, 48, 0, Math.PI * 2);
        ctx.fill();
      }

      // Heatsink copper outer fins
      ctx.fillStyle = '#473c2e';
      ctx.strokeStyle = n.completed ? '#7be297' : (isThrottled ? '#9aa365' : '#b89158');
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const px = Math.cos(a) * 32;
        const py = Math.sin(a) * 32;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Charge gauge track
      ctx.strokeStyle = 'rgba(12, 16, 18, 0.85)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(0, 0, 23, 0, Math.PI * 2);
      ctx.stroke();

      // Active charge arc
      if (ratio > 0.005) {
        ctx.strokeStyle = n.completed ? '#7be297' : (isThrottled ? '#b4bd6f' : tempColor(0.5 + ratio * 0.5, 1));
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, 23, -Math.PI / 2, -Math.PI / 2 + ratio * Math.PI * 2);
        ctx.stroke();
      }

      // Rotating thermal turbine core
      ctx.save();
      ctx.rotate(n.rotorAngle);
      ctx.fillStyle = '#1d2426';
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = n.completed ? '#a2ffc0' : (n.flow > 0.04 ? tempColor(n.temp, 0.95) : '#536b6b');
      ctx.strokeStyle = n.completed ? '#d9ffe2' : '#172426';
      ctx.lineWidth = 1;
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(3, -3);
        ctx.lineTo(10, -5.5);
        ctx.lineTo(14, -2.5);
        ctx.lineTo(14, 2.5);
        ctx.lineTo(10, 5.5);
        ctx.lineTo(3, 3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = n.completed ? '#eaffee' : tempCoreColor(n.temp, 0.95);
      ctx.beginPath();
      ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.68)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Silt coating overlay when throttled
      if (isThrottled) {
        ctx.fillStyle = `rgba(98, 108, 66, ${0.42 * n.siltCoat + 0.12})`;
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.fill();

        if (isHover) {
          ctx.strokeStyle = '#e7f5a3';
          ctx.lineWidth = 2.4;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.arc(0, 0, 38, this.time * 2, this.time * 2 + Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // Crisp % pill badge
      ctx.fillStyle = 'rgba(13, 18, 20, 0.92)';
      ctx.beginPath();
      ctx.roundRect(-21, 24, 42, 16, 5);
      ctx.fill();
      ctx.fillStyle = n.completed ? '#8cf5a8' : (isThrottled ? '#d4de92' : '#ffe39c');
      ctx.font = '800 10px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(n.completed ? 'LOCK' : (isThrottled ? 'SILT!' : `${Math.round(ratio * 100)}%`), 0, 32);

      ctx.restore();
    }

    _drawDoors(ctx) {
      for (const d of this.doors) {
        const x = 1138;
        const y = d.y;
        const h = 92;
        const w = 112;
        const openingEase = 1 - Math.pow(1 - clamp(d.openAnim, 0, 1), 3);
        const slide = openingEase * 28;

        ctx.save();
        // Door recessed alcove glow
        ctx.fillStyle = d.open ? '#173828' : '#121515';
        ctx.fillRect(x, y - h / 2, w, h);

        if (d.open) {
          const glow = ctx.createLinearGradient(x, y, x + w, y);
          glow.addColorStop(0, 'rgba(123, 226, 151, 0.52)');
          glow.addColorStop(1, 'rgba(255, 225, 145, 0.3)');
          ctx.fillStyle = glow;
          ctx.fillRect(x + 2, y - h / 2 + 4, w - 4, h - 8);
        }

        // Upper and lower sliding blast leaves
        const leafH = h * 0.5 - 2;
        ctx.fillStyle = d.open ? '#25483e' : '#344648';
        ctx.strokeStyle = d.open ? '#7be297' : '#7d9a95';
        ctx.lineWidth = 2;

        // Top leaf
        ctx.fillRect(x + 6, y - h / 2 - slide, w - 12, leafH);
        ctx.strokeRect(x + 6, y - h / 2 - slide, w - 12, leafH);
        // Bottom leaf
        ctx.fillRect(x + 6, y + 2 + slide, w - 12, leafH);
        ctx.strokeRect(x + 6, y + 2 + slide, w - 12, leafH);

        ctx.strokeStyle = 'rgba(177, 205, 196, 0.24)';
        ctx.lineWidth = 1;
        for (const leafY of [y - h / 2 - slide, y + 2 + slide]) {
          for (let rib = 1; rib <= 2; rib++) {
            const ry = leafY + leafH * (rib / 3);
            ctx.beginPath();
            ctx.moveTo(x + 12, ry);
            ctx.lineTo(x + w - 12, ry);
            ctx.stroke();
          }
        }

        ctx.fillStyle = d.open ? '#9dffd0' : '#a9c2ba';
        for (const [bx, by] of [
          [x + 10, y - h / 2 + 8 - slide],
          [x + w - 10, y - h / 2 + 8 - slide],
          [x + 10, y + h / 2 - 8 + slide],
          [x + w - 10, y + h / 2 - 8 + slide]
        ]) {
          ctx.beginPath();
          ctx.arc(bx, by, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }

        // Progress chevron bars inside door frame
        if (!d.open) {
          const barW = (w - 28) * d.progress;
          ctx.fillStyle = '#1b1d1b';
          ctx.fillRect(x + 14, y - 7, w - 28, 14);
          ctx.fillStyle = d.progress > 0.7 ? '#ffe08a' : '#ef8d32';
          ctx.fillRect(x + 14, y - 7, barW, 14);
        } else {
          ctx.fillStyle = '#a8ffbf';
          ctx.font = '900 13px "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('OPEN', x + w * 0.5, y);
        }

        // Door frame border
        ctx.strokeStyle = d.open ? '#7be297' : '#a98249';
        ctx.lineWidth = 3;
        ctx.strokeRect(x, y - h / 2, w, h);

        // Door label
        ctx.fillStyle = 'rgba(243, 234, 216, 0.85)';
        ctx.font = '800 9.5px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(d.label, x + w * 0.5, y + h / 2 + 13);
        ctx.restore();
      }

      const exitOpen = this.doors.length > 0 && this.doors.every((d) => d.open);
      const exitPulse = 0.52 + Math.sin(this.time * 3) * 0.12;
      const gateX = 1256;
      const gateY = VH * 0.5;
      const gateW = 18;
      const gateH = 116;
      ctx.save();
      ctx.fillStyle = '#102124';
      ctx.fillRect(gateX, gateY - gateH / 2, gateW, gateH);
      ctx.strokeStyle = exitOpen ? `rgba(132, 255, 202, ${exitPulse})` : '#607d7c';
      ctx.lineWidth = 2;
      ctx.strokeRect(gateX, gateY - gateH / 2, gateW, gateH);

      if (exitOpen) {
        ctx.fillStyle = `rgba(70, 224, 161, ${exitPulse * 0.35})`;
        ctx.fillRect(gateX + 2, gateY - gateH / 2 + 2, gateW - 4, gateH - 4);
      }

      for (let bar = 0; bar < 4; bar++) {
        const side = (bar - 1.5) / 1.5;
        const slide = exitOpen ? side * 7 : 0;
        ctx.fillStyle = exitOpen ? '#82e8b3' : '#668281';
        ctx.fillRect(gateX + 4 + bar * 3 + slide, gateY - gateH / 2 + 5, 2, gateH - 10);
      }
      ctx.fillStyle = exitOpen ? '#c5ffe1' : '#8dadaa';
      ctx.font = '800 8px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('EXIT', gateX + gateW / 2, gateY - gateH / 2 - 7);
      ctx.restore();
    }

    _drawThermalPickup(ctx) {
      const pickup = this.thermalPickup;
      if (!pickup) return;

      const pulse = 0.5 + 0.5 * Math.sin(pickup.phase * 2);
      const fade = pickup.life < 2 ? 0.45 + pulse * 0.55 : 1;
      const bob = Math.sin(pickup.phase) * 2;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(pickup.x, pickup.y - 8 + bob);

      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 28 + pulse * 5);
      glow.addColorStop(0, 'rgba(147, 255, 233, 0.62)');
      glow.addColorStop(1, 'rgba(84, 224, 211, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(127, 245, 225, ${0.5 + pulse * 0.45})`;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, 15 + pulse * 2, this.time * 0.8, this.time * 0.8 + Math.PI * 1.6);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.rotate(pickup.phase * 0.35);
      ctx.fillStyle = '#245750';
      ctx.strokeStyle = '#a8fff0';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(8, -3);
      ctx.lineTo(5, 9);
      ctx.lineTo(0, 12);
      ctx.lineTo(-5, 9);
      ctx.lineTo(-8, -3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#bffff0';
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(4, -2);
      ctx.lineTo(2, 6);
      ctx.lineTo(0, 8);
      ctx.lineTo(-2, 6);
      ctx.lineTo(-4, -2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = fade;
      ctx.fillStyle = '#bffff0';
      ctx.font = '800 7px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SURGE CORE', pickup.x, pickup.y - 31 + bob);
      ctx.restore();
    }

    _drawGantryAndEngineer(ctx) {
      const g = this.level.gantry;
      ctx.save();

      // Subtle drop shadow around gantry
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.fillRect(g.x, g.y - 3, g.width, 16);
      ctx.fillStyle = '#333b3d';
      ctx.strokeStyle = '#9c7d50';
      ctx.lineWidth = 1.8;
      ctx.fillRect(g.x, g.y - 8, g.width, 13);
      ctx.strokeRect(g.x, g.y - 8, g.width, 13);

      // Subtle catwalk grating lines
      ctx.strokeStyle = 'rgba(220, 195, 145, 0.18)';
      ctx.lineWidth = 1;
      for (let gx = g.x + 12; gx < g.x + g.width; gx += 12) {
        ctx.beginPath();
        ctx.moveTo(gx, g.y - 8);
        ctx.lineTo(gx, g.y + 4);
        ctx.stroke();
      }

      // Also draw a small subtle brass rail along the catwalk back edge
      ctx.strokeStyle = 'rgba(201, 157, 89, 0.32)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(g.x, g.y - 16);
      ctx.lineTo(g.x + g.width, g.y - 16);
      ctx.stroke();
      for (let rx = g.x; rx <= g.x + g.width; rx += 64) {
        ctx.beginPath();
        ctx.moveTo(rx, g.y - 16);
        ctx.lineTo(rx, g.y - 8);
        ctx.stroke();
      }

      this._drawThermalPickup(ctx);

      // Live Engineer tool beam when flipping a switch or dredging silt
      const eng = this.engineer;
      if (eng.actionTimer > 0) {
        const a = eng.actionTimer / 0.42;
        ctx.save();
        ctx.strokeStyle = eng.actionKind === 'steam'
          ? `rgba(224, 245, 226, ${a * 0.5})`
          : `rgba(255, 214, 122, ${a * 0.45})`;
        ctx.lineWidth = eng.actionKind === 'steam' ? 4 : 2.2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(eng.x, eng.y - 12);
        ctx.lineTo(eng.actionX, eng.actionY);
        ctx.stroke();
        ctx.restore();
      }

      // Engineer stands on top edge of foreground catwalk (slightly taller for readability)
      const walking = eng.moving || Math.hypot(eng.targetX - eng.x, eng.targetY - eng.y) > 2;
      const bob = walking ? Math.sin(eng.walkPhase) * 2.4 : Math.sin(this.time * 3) * 0.7;
      ctx.translate(eng.x, eng.y - 15 + bob);
      ctx.scale(1.12, 1.12);

      const stride = walking ? Math.sin(eng.walkPhase) * 2 : Math.sin(this.time * 2) * 0.35;

      // Backpack, arms, and stepping legs establish a readable silhouette.
      ctx.fillStyle = '#405456';
      ctx.strokeStyle = '#1b292b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-9, -1, 4, 9, 1.5);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#203033';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-3.5, 8);
      ctx.lineTo(-4 + stride, 12);
      ctx.lineTo(-6 + stride, 13);
      ctx.moveTo(3.5, 8);
      ctx.lineTo(4 - stride, 12);
      ctx.lineTo(6 - stride, 13);
      ctx.stroke();

      ctx.strokeStyle = '#d17b3d';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-5, 0);
      ctx.lineTo(-8, 4);
      ctx.moveTo(5, 0);
      ctx.lineTo(eng.facing * (8 + (eng.actionTimer > 0 ? 2 : 0)), 3);
      ctx.stroke();

      // Copper coat body
      ctx.fillStyle = '#bd6c33';
      ctx.strokeStyle = '#332012';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-6.5, -3, 13, 13, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f2bb6f';
      ctx.fillRect(-4, 3, 8, 1.5);
      ctx.strokeStyle = 'rgba(255, 222, 169, 0.62)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-2, -1);
      ctx.lineTo(-2, 2);
      ctx.stroke();

      // Brass hardhat
      ctx.fillStyle = '#f2c86b';
      ctx.beginPath();
      ctx.arc(0, -8, 6.2, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(-7.5, -9, 15, 2.2);

      // Warm headlamp dot
      ctx.fillStyle = '#fff9d6';
      ctx.beginPath();
      ctx.arc(eng.facing * 4.5, -10.5, 2, 0, Math.PI * 2);
      ctx.fill();

      if (eng.actionTimer > 0) {
        ctx.strokeStyle = eng.actionKind === 'steam' ? '#b9fff0' : '#ffe1a0';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(eng.facing * 8, 3);
        ctx.lineTo(eng.facing * 12, -1);
        ctx.lineTo(eng.facing * 15, 0);
        ctx.lineTo(eng.facing * 12, 2);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawEmpPylon(ctx) {
      const p = this.level.empPylon;
      const warn = this.empTimer <= 2.4 && this.mode === 'playing';
      const charge = clamp(1 - this.empTimer / this.level.empInterval, 0, 1);

      // Electric telegraph arc from pylon to lastUsedSwitchId
      if (warn && this.lastUsedSwitchId) {
        const target = this.nodeMap[this.lastUsedSwitchId];
        if (target && target.lockTimer <= 0) {
          ctx.save();
          ctx.strokeStyle = `rgba(116, 238, 255, ${0.48 + 0.45 * Math.sin(this.time * 32)})`;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          const steps = 8;
          for (let i = 1; i < steps; i++) {
            const t = i / steps;
            const jx = (Math.random() - 0.5) * 18;
            const jy = (Math.random() - 0.5) * 14;
            ctx.lineTo(lerp(p.x, target.x, t) + jx, lerp(p.y, target.y, t) + jy);
          }
          ctx.lineTo(target.x, target.y);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Pylon dome
      ctx.save();
      ctx.translate(p.x, p.y);

      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, warn ? 46 : 30);
      glow.addColorStop(0, warn ? 'rgba(130, 244, 255, 0.72)' : 'rgba(92, 225, 255, 0.25)');
      glow.addColorStop(1, 'rgba(92, 225, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 46, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1b2b34';
      ctx.strokeStyle = warn ? '#96f4ff' : '#4a859e';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Charge arc
      ctx.strokeStyle = warn ? '#ffffff' : '#5ce1ff';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, 22, -Math.PI / 2, -Math.PI / 2 + charge * Math.PI * 2);
      ctx.stroke();

      // Lightning glyph inside pylon
      ctx.fillStyle = warn ? '#ffffff' : '#7ae9ff';
      ctx.beginPath();
      ctx.moveTo(2, -9);
      ctx.lineTo(-5, 1);
      ctx.lineTo(0, 1);
      ctx.lineTo(-2, 9);
      ctx.lineTo(6, -1);
      ctx.lineTo(1, -1);
      ctx.closePath();
      ctx.fill();

      // Tiny EMP pylon label
      ctx.fillStyle = warn ? '#a8f6ff' : 'rgba(146, 224, 240, 0.78)';
      ctx.font = '800 8.5px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('EMP', 0, 32);

      ctx.restore();
    }

    _drawEffects(ctx) {
      for (const w of this.waves) {
        const a = clamp(w.life / w.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.strokeStyle = w.color;
        ctx.lineWidth = w.lineWidth * (0.4 + 0.6 * a);
        ctx.beginPath();
        ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (const p of this.particles) {
        const a = clamp(p.life / p.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = p.kind === 'steam' ? a * 0.45 : a;
        ctx.fillStyle = p.color;
        if (p.kind === 'spark') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(0.8, p.r * 0.6);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
          ctx.stroke();
        } else if (p.kind === 'silt') {
          ctx.translate(p.x, p.y);
          ctx.rotate(Math.atan2(p.vy, p.vx));
          ctx.beginPath();
          ctx.ellipse(0, 0, p.r * 1.3, p.r * 0.68, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      for (const popup of this.popups) {
        const alpha = clamp(popup.life / popup.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '800 10px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(7, 17, 19, 0.88)';
        ctx.strokeText(popup.text, popup.x, popup.y);
        ctx.fillStyle = popup.color;
        ctx.fillText(popup.text, popup.x, popup.y);
        ctx.restore();
      }
    }

    _loop(ts) {
      const dt = Math.min(0.05, Math.max(0, (ts - this.lastFrame) / 1000));
      this.lastFrame = ts;
      if (!document.hidden) {
        if (dt > 0) this._update(dt);
        this._render();
      }
      requestAnimationFrame((next) => this._loop(next));
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.hydraGame = new HydraGame();
  });
})();
