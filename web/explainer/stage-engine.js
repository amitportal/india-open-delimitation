// Shared timeline, playback and drawing primitives for the citizen explainer lab.
export function clamp01(t) {
  return Math.max(0, Math.min(1, t));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smooth(t) {
  const x = clamp01(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

export function drawRoundRect(ctx, x, y, w, h, r = 8) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export class StageController {
  constructor(dom) {
    this.canvas = dom.canvas;
    this.wrap = this.canvas.parentElement;
    this.ctx = dom.canvas.getContext("2d");
    this.actBadgeEl = dom.actBadge;
    this.formulaEl = dom.formula;
    this.narrationEl = dom.narration;
    this.scrubberEl = dom.scrubber;
    this.playBtnEl = dom.playBtn;
    this.holdBtnEl = dom.holdBtn || null;
    this.speedBtnEl = dom.speedBtn;
    this.actPillsEl = dom.actPills;
    this.sandboxEl = dom.sandbox;
    this.titleEl = dom.title;
    this.subtitleEl = dom.subtitle;
    this.linksEl = dom.links;
    this.evidenceEl = dom.evidence || null;
    this.onChapterChange = typeof dom.onChapterChange === "function" ? dom.onChapterChange : null;

    this.width = 640;
    this.height = 440;
    this.theatre = null;
    this.actIndex = 0;
    this.actProgress = 0;
    this.elapsed = 0;
    this.speed = 1;
    this.isPlaying = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.holdChapter = false;
    this.isDwelling = false;
    this.dwellRemaining = 0;
    this.inViewport = !("IntersectionObserver" in window);
    this.rafId = 0;
    this.lastTs = 0;

    this._bindTransport();
    this._bindResize();
    this._bindVisibility();
    this._loop(performance.now());
  }

  _bindTransport() {
    this.playBtnEl.addEventListener("click", () => {
      this.setPlaying(!this.isPlaying);
    });

    if (this.holdBtnEl) {
      this.holdBtnEl.addEventListener("click", () => {
        this.holdChapter = !this.holdChapter;
        this._syncHoldButton();
      });
    }

    this.scrubberEl.addEventListener("input", () => {
      this.setPlaying(false);
      const val = Number(this.scrubberEl.value);
      this.actProgress = clamp01(val / 100);
      this.isDwelling = false;
      this.dwellRemaining = 0;
      this.theatre?.onSeek?.();
      this.renderFrame();
    });

    this.speedBtnEl.textContent = `Speed: ${this.speed}x`;
    this.speedBtnEl.addEventListener("click", () => {
      const speeds = [0.5, 0.75, 1, 1.5];
      const next = speeds[(speeds.indexOf(this.speed) + 1) % speeds.length];
      this.speed = next;
      this.speedBtnEl.textContent = `Speed: ${next}x`;
    });
  }

  _bindResize() {
    const updateSize = () => {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = rect.width;
      this.height = rect.height;
      this.canvas.width = Math.round(rect.width * dpr);
      this.canvas.height = Math.round(rect.height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.renderFrame();
    };
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => this.renderFrame());
    }
    this.updateSize = updateSize;
    this._resizeObserver = new ResizeObserver(updateSize);
    this._resizeObserver.observe(this.canvas);
    updateSize();
  }

  _bindVisibility() {
    if (!("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(
      (entries) => {
        this.inViewport = entries.some((e) => e.intersectionRatio >= 0.35);
        if (this.inViewport) this.renderFrame();
      },
      { threshold: 0.35 }
    );
    io.observe(this.canvas.parentElement);
  }

  setPlaying(on) {
    this.isPlaying = on;
    this._syncPlayButton();
  }

  _syncPlayButton() {
    this.playBtnEl.textContent = this.isPlaying ? "Pause" : "Play";
    this.playBtnEl.setAttribute("aria-pressed", String(this.isPlaying));
  }

  _syncHoldButton() {
    if (!this.holdBtnEl) return;
    this.holdBtnEl.textContent = this.holdChapter ? "Held" : "Hold";
    this.holdBtnEl.setAttribute("aria-pressed", String(this.holdChapter));
  }

  mount(theatre) {
    if (this.theatre && typeof this.theatre.unmount === "function") {
      this.theatre.unmount();
    }
    this.theatre = theatre;
    const shell = this.canvas.closest(".cl-shell");
    if (shell) shell.dataset.lab = theatre.id;
    this.actIndex = 0;
    this.actProgress = this.isPlaying ? 0 : (theatre.preview ?? 0.9);
    this.isDwelling = false;
    this.dwellRemaining = 0;
    this.scrubberEl.value = String(Math.round(this.actProgress * 100));
    this.elapsed = 0;

    this.titleEl.textContent = theatre.title;
    this.subtitleEl.textContent = theatre.subtitle;
    this.linksEl.innerHTML = "";
    for (const link of theatre.links || []) {
      const a = document.createElement("a");
      a.className = "cl-link";
      a.href = link.url;
      if (/^https?:/.test(link.url)) {
        a.target = "_blank";
        a.rel = "noopener noreferrer";
      }
      a.textContent = link.label;
      this.linksEl.appendChild(a);
    }

    this.actPillsEl.innerHTML = "";
    theatre.acts.forEach((act, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cl-pill" + (idx === 0 ? " active" : "");
      btn.textContent = `${act.shortLabel}`;
      btn.title = `${act.shortLabel}: ${act.title}`;
      btn.addEventListener("click", () => this.goToAct(idx, undefined, { userInitiated: true }));
      this.actPillsEl.appendChild(btn);
    });

    this.sandboxEl.innerHTML = "";
    if (typeof theatre.buildSandbox === "function") {
      theatre.buildSandbox(this.sandboxEl, {
        goToAct: (idx, progress, opts) => this.goToAct(idx, progress, opts),
        redraw: () => {
          if (this.theatre === theatre) this.renderFrame();
        },
        pause: () => this.setPlaying(false),
        wrap: this.wrap,
      });
    }

    if (this.evidenceEl) {
      this.evidenceEl.innerHTML = "";
      if (typeof theatre.buildEvidence === "function") {
        theatre.buildEvidence(this.evidenceEl);
        this.evidenceEl.hidden = false;
      } else {
        this.evidenceEl.hidden = true;
      }
    }

    this._syncActMeta(false);
    this._syncPlayButton();
    this._syncHoldButton();
    this.updateSize();
  }

  goToAct(idx, progress, { userInitiated = false } = {}) {
    if (!this.theatre) return;
    const maxIdx = this.theatre.acts.length - 1;
    this.actIndex = Math.max(0, Math.min(maxIdx, idx));
    const resolvedProgress = progress === undefined
      ? (this.isPlaying ? 0 : (this.theatre?.preview ?? 0.9))
      : progress;
    this.actProgress = clamp01(resolvedProgress);
    this.isDwelling = false;
    this.dwellRemaining = 0;
    this.scrubberEl.value = String(Math.round(this.actProgress * 100));
    this._syncActMeta(userInitiated);
    this.renderFrame();
  }

  stepAct(delta, opts = {}) {
    if (!this.theatre) return;
    const len = this.theatre.acts.length;
    this.goToAct((this.actIndex + delta + len) % len, undefined, opts);
  }

  _syncActMeta(userInitiated = false) {
    if (!this.theatre) return;
    const act = this.theatre.acts[this.actIndex];
    this.theatre.onAct?.(this.actIndex);
    this.canvas.setAttribute("aria-label", act.title);
    this.actBadgeEl.textContent = act.title;
    this.formulaEl.textContent = act.formulaFallback;
    this.narrationEl.textContent = act.narration;

    const pills = this.actPillsEl.querySelectorAll(".cl-pill");
    pills.forEach((p, i) => {
      p.classList.toggle("active", i === this.actIndex);
      p.setAttribute("aria-pressed", String(i === this.actIndex));
    });

    if (this.onChapterChange) {
      this.onChapterChange(this.actIndex, Boolean(userInitiated));
    }
  }

  renderFrame() {
    if (!this.theatre || !this.ctx) return;
    this.ctx.save();
    const w = this.width;
    const h = this.height;
    this.theatre.render(this.ctx, {
      w,
      h,
      visible: this.inViewport,
      actIndex: this.actIndex,
      t: this.actProgress,
      elapsed: this.elapsed,
    });
    this.ctx.restore();
  }

  _loop(ts) {
    const dt = this.lastTs ? Math.min((ts - this.lastTs) / 1000, 0.08) : 0.016;
    this.lastTs = ts;
    if (this.theatre && this.inViewport && this.isPlaying && !document.hidden) {
      this.elapsed += dt * this.speed;
      const acts = this.theatre.acts;
      const act = acts[this.actIndex];
      if (this.isDwelling) {
        this.actProgress = 1;
        if (!this.holdChapter) {
          this.dwellRemaining -= dt;
          if (this.dwellRemaining <= 0) {
            this.actIndex = (this.actIndex + 1) % acts.length;
            this.actProgress = 0;
            this.isDwelling = false;
            this.dwellRemaining = 0;
            this._syncActMeta(false);
          }
        }
      } else {
        const duration = (act && act.durationSec) || 13.5;
        this.actProgress += (dt * this.speed) / duration;
        if (this.actProgress >= 1) {
          this.actProgress = 1;
          this.isDwelling = true;
          this.dwellRemaining = this.actIndex === acts.length - 1 ? 18.0 : 3.6;
        }
      }
      this.scrubberEl.value = String(Math.round(this.actProgress * 100));
      this.renderFrame();
    }
    this.rafId = requestAnimationFrame((nextTs) => this._loop(nextTs));
  }
}
