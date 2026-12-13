import { StageController } from "./stage-engine.js";
import { createDelimitationLab } from "./delimitation-lab.js";

function parseStoryHash(hash) {
  const m = String(hash || "").match(/^#story-([1-8])$/);
  return m ? Number(m[1]) - 1 : null;
}

async function initCitizenLab() {
  const section = document.getElementById("citizen-lab");
  const canvas = document.getElementById("clCanvas");
  const badge = document.getElementById("clBadge");
  const formula = document.getElementById("clFormula");
  const narration = document.getElementById("clNarration");
  const scrubber = document.getElementById("clScrubber");
  const playBtn = document.getElementById("clPlay");
  const prevBtn = document.getElementById("clPrev");
  const nextBtn = document.getElementById("clNext");
  const holdBtn = document.getElementById("clHold");
  const speedBtn = document.getElementById("clSpeed");
  const pills = document.getElementById("clPills");
  const sandbox = document.getElementById("clSandbox");
  const evidence = document.getElementById("clEvidence");
  const title = document.getElementById("clTitle");
  const subtitle = document.getElementById("clSubtitle");
  const links = document.getElementById("clLinks");

  if (!section || !canvas || !narration) return;

  try {
    const res = await fetch("/data/india/explainer.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    const controller = new StageController({
      canvas,
      actBadge: badge,
      formula,
      narration,
      scrubber,
      playBtn,
      holdBtn,
      speedBtn,
      actPills: pills,
      sandbox,
      evidence,
      title,
      subtitle,
      links,
      onChapterChange(idx, userInitiated) {
        if (!userInitiated) return;
        try {
          const nextHash = `#story-${idx + 1}`;
          window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${nextHash}`);
        } catch (_e) {
          // ignore restricted history environments
        }
      },
    });

    const lab = createDelimitationLab(data);
    controller.mount(lab);

    prevBtn.addEventListener("click", () => controller.stepAct(-1, { userInitiated: true }));
    nextBtn.addEventListener("click", () => controller.stepAct(1, { userInitiated: true }));

    section.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const active = document.activeElement;
      if (active && /^(TEXTAREA|SELECT|INPUT)$/i.test(active.tagName)) return;
      e.preventDefault();
      controller.stepAct(e.key === "ArrowRight" ? 1 : -1, { userInitiated: true });
    });

    const jumpFromHash = (scroll) => {
      const idx = parseStoryHash(window.location.hash);
      if (idx === null) return;
      controller.setPlaying(false);
      controller.goToAct(idx, lab.preview ?? 0.33, { userInitiated: false });
      if (scroll) {
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        section.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
      }
    };

    jumpFromHash(true);
    window.addEventListener("hashchange", () => jumpFromHash(false));
  } catch (err) {
    if (subtitle) subtitle.textContent = "Could not load explainer dataset";
    narration.textContent = `Unable to load the 8-chapter interactive explainer data (${err.message || err}). You can still explore the interactive sections and real state maps below.`;
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initCitizenLab);
} else {
  initCitizenLab();
}
