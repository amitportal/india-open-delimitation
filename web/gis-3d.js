/* Shared Three.js 3D GIS Cartographic Engine (zero-build classic script)
 * Powers 3D extruded GeoJSON relief/prisms, draped CWC rivers, protected wildlife forests,
 * clickable 3D "Why This Boundary?" ridges, and smooth metric tweening across all pages.
 */
(function (global) {
  "use strict";

  let threePromise = null;
  let webglSupportedCache = null;

  function loadThree() {
    if (!threePromise) {
      threePromise = import("/vendor/three.module.min.js");
    }
    return threePromise;
  }

  function isWebGLAvailable() {
    if (webglSupportedCache !== null) return webglSupportedCache;
    if (typeof document === "undefined") {
      webglSupportedCache = false;
      return false;
    }
    try {
      const c = document.createElement("canvas");
      const gl =
        c.getContext("webgl2", { alpha: true, antialias: true }) ||
        c.getContext("webgl", { alpha: true, antialias: true });
      webglSupportedCache = Boolean(gl);
      if (gl && gl.getExtension) {
        const lose = gl.getExtension("WEBGL_lose_context");
        if (lose) lose.loseContext();
      }
    } catch (_err) {
      webglSupportedCache = false;
    }
    return webglSupportedCache;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function escHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* ==================== RING GEOMETRY & ADAPTIVE RDP SIMPLIFIER ==================== */

  function perpDistSq(pt, a, b) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const lenSq = dx * dx + dy * dy;
    if (lenSq <= 1e-18) {
      const ex = pt[0] - a[0];
      const ey = pt[1] - a[1];
      return ex * ex + ey * ey;
    }
    let t = ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / lenSq;
    t = clamp(t, 0, 1);
    const px = a[0] + t * dx;
    const py = a[1] + t * dy;
    const ex = pt[0] - px;
    const ey = pt[1] - py;
    return ex * ex + ey * ey;
  }

  function rdpIterative(pts, tolSq) {
    const n = pts.length;
    if (n <= 3) return pts;
    const keep = new Uint8Array(n);
    keep[0] = 1;
    keep[n - 1] = 1;
    const stack = [[0, n - 1]];
    while (stack.length) {
      const pair = stack.pop();
      const s = pair[0];
      const e = pair[1];
      let maxD = -1;
      let idx = -1;
      for (let i = s + 1; i < e; i++) {
        const d = perpDistSq(pts[i], pts[s], pts[e]);
        if (d > maxD) {
          maxD = d;
          idx = i;
        }
      }
      if (maxD > tolSq && idx !== -1) {
        keep[idx] = 1;
        stack.push([s, idx], [idx, e]);
      }
    }
    const out = [];
    for (let i = 0; i < n; i++) {
      if (keep[i]) out.push(pts[i]);
    }
    return out;
  }

  function ringSignedArea(pts) {
    let area = 0;
    for (let i = 0, n = pts.length; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      area += a[0] * b[1] - b[0] * a[1];
    }
    return area * 0.5;
  }

  function simplifyRing(ring, tol, maxPts) {
    if (!Array.isArray(ring) || ring.length < 3) return null;
    const cleaned = [];
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i];
      if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
      if (cleaned.length) {
        const prev = cleaned[cleaned.length - 1];
        if (Math.abs(p[0] - prev[0]) < 1e-9 && Math.abs(p[1] - prev[1]) < 1e-9) continue;
      }
      cleaned.push([p[0], p[1]]);
    }
    if (cleaned.length > 1) {
      const first = cleaned[0];
      const last = cleaned[cleaned.length - 1];
      if (Math.abs(first[0] - last[0]) < 1e-9 && Math.abs(first[1] - last[1]) < 1e-9) {
        cleaned.pop();
      }
    }
    if (cleaned.length < 3) return null;

    let curTol = Math.max(0, Number(tol) || 0);
    const limit = Math.max(12, Number(maxPts) || 120);
    let out = curTol > 0 ? rdpIterative(cleaned, curTol * curTol) : cleaned;

    let guard = 0;
    while (out.length > limit && guard < 8) {
      curTol = curTol > 0 ? curTol * 1.65 : 0.008;
      out = rdpIterative(out, curTol * curTol);
      guard++;
    }
    if (out.length < 3) return null;
    return out;
  }

  function simplifyLine(coords, tol, maxPts) {
    if (!Array.isArray(coords) || coords.length < 2) return null;
    const cleaned = [];
    for (let i = 0; i < coords.length; i++) {
      const p = coords[i];
      if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
      if (cleaned.length) {
        const prev = cleaned[cleaned.length - 1];
        if (Math.abs(p[0] - prev[0]) < 1e-9 && Math.abs(p[1] - prev[1]) < 1e-9) continue;
      }
      cleaned.push([p[0], p[1]]);
    }
    if (cleaned.length < 2) return null;
    let curTol = Math.max(0, Number(tol) || 0);
    const limit = Math.max(8, Number(maxPts) || 140);
    let out = curTol > 0 ? rdpIterative(cleaned, curTol * curTol) : cleaned;
    let guard = 0;
    while (out.length > limit && guard < 7) {
      curTol = curTol > 0 ? curTol * 1.7 : 0.01;
      out = rdpIterative(out, curTol * curTol);
      guard++;
    }
    return out.length >= 2 ? out : null;
  }

  /* ==================== GIS METRIC & RELIEF SCORING ==================== */

  function terrainScoreFromProps(props) {
    const p = props || {};
    if (typeof p.mean_elevation_m === "number") {
      const elevNorm = clamp((p.mean_elevation_m - 220) / 1450, 0, 1);
      const slopeNorm = clamp((Number(p.slope_deg) || 0) / 28, 0, 1);
      return clamp(0.18 + elevNorm * 0.62 + slopeNorm * 0.25 + (p.in_protected_core ? 0.12 : 0), 0.14, 1.0);
    }
    if (p.lulc_profile && typeof p.lulc_profile === "object") {
      const l = p.lulc_profile;
      const frontier = Number(l.frontier || 0);
      const forest = Number(l.forest || 0);
      const pastoral = Number(l.pastoral || 0);
      const habitation = Number(l.habitation || 0);
      const hydro = Number(l.hydro || 0);
      const agrarian = Number(l.agrarian || 0);
      const raw =
        frontier * 1.05 +
        forest * 0.58 +
        pastoral * 0.42 +
        habitation * 0.26 +
        hydro * 0.16 +
        agrarian * 0.13;
      const esreBoost = p.is_esre ? 0.34 : 0;
      return clamp(0.16 + raw * 0.78 + esreBoost, 0.15, 1.0);
    }
    // State / district fallback using ESRE, area, IoU, or latitude relief cue
    if (p.is_esre) return 0.92;
    if (typeof p.esre_seats === "number" && p.esre_seats > 0) {
      return clamp(0.55 + p.esre_seats * 0.12, 0.55, 0.95);
    }
    if (typeof p.density_2011 === "number") {
      return clamp(0.2 + Math.log10(Math.max(10, p.density_2011)) / 4.2, 0.2, 0.92);
    }
    if (typeof p.area_iou === "number") {
      return clamp(0.28 + p.area_iou * 0.5, 0.24, 0.84);
    }
    if (typeof p.population === "number") {
      return clamp(0.24 + Math.min(0.55, Math.sqrt(Math.max(0, p.population) / 250000) * 0.28), 0.2, 0.85);
    }
    return 0.34;
  }

  /* ==================== BOUNDING BOX & PLANAR PROJECTOR ==================== */

  function iterCoords(geom, fn) {
    if (!geom || !geom.coordinates) return;
    const t = geom.type;
    const c = geom.coordinates;
    if (t === "Point") {
      fn(c);
    } else if (t === "LineString" || t === "MultiPoint") {
      for (let i = 0; i < c.length; i++) fn(c[i]);
    } else if (t === "Polygon" || t === "MultiLineString") {
      for (let i = 0; i < c.length; i++) {
        const r = c[i];
        for (let j = 0; j < r.length; j++) fn(r[j]);
      }
    } else if (t === "MultiPolygon") {
      for (let i = 0; i < c.length; i++) {
        const poly = c[i];
        for (let j = 0; j < poly.length; j++) {
          const r = poly[j];
          for (let k = 0; k < r.length; k++) fn(r[k]);
        }
      }
    }
  }

  function computeBBox(fc) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const feats = (fc && fc.features) || [];
    for (let i = 0; i < feats.length; i++) {
      iterCoords(feats[i] && feats[i].geometry, (pt) => {
        if (!pt || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) return;
        if (pt[0] < minX) minX = pt[0];
        if (pt[0] > maxX) maxX = pt[0];
        if (pt[1] < minY) minY = pt[1];
        if (pt[1] > maxY) maxY = pt[1];
      });
    }
    if (!Number.isFinite(minX)) return [68, 6, 97.5, 37.5];
    return [minX, minY, maxX, maxY];
  }

  function buildProjector(bbox, opts) {
    const o = opts || {};
    const isGeo = o.isGeo !== false;
    const spanX = o.worldWidth || 15.2;
    const spanZ = o.worldDepth || 10.6;
    const minX = bbox[0];
    const minY = bbox[1];
    const maxX = bbox[2];
    const maxY = bbox[3];
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const cosLat = isGeo ? Math.max(0.35, Math.cos((cy * Math.PI) / 180)) : 1;
    const rawW = Math.max(1e-6, (maxX - minX) * cosLat);
    const rawH = Math.max(1e-6, maxY - minY);
    const scale = Math.min(spanX / rawW, spanZ / rawH);
    const halfW = (rawW * scale) * 0.5;
    const halfD = (rawH * scale) * 0.5;

    function project(pt) {
      const wx = (pt[0] - cx) * cosLat * scale;
      const wz = isGeo ? -(pt[1] - cy) * scale : (pt[1] - cy) * scale;
      return [wx, wz];
    }

    return {
      bbox,
      cx,
      cy,
      cosLat,
      scale,
      halfW,
      halfD,
      isGeo,
      project,
    };
  }

  /* ==================== PURE THREE.JS GEOJSON MESH BUILDER (TESTABLE IN NODE ESM) ==================== */

  function extractPolygons(geom) {
    if (!geom || !geom.coordinates) return [];
    if (geom.type === "Polygon") return [geom.coordinates];
    if (geom.type === "MultiPolygon") return geom.coordinates;
    return [];
  }

  function extractLines(geom) {
    if (!geom || !geom.coordinates) return [];
    if (geom.type === "LineString") return [geom.coordinates];
    if (geom.type === "MultiLineString") return geom.coordinates;
    if (geom.type === "Polygon") return geom.coordinates;
    if (geom.type === "MultiPolygon") {
      const out = [];
      for (let i = 0; i < geom.coordinates.length; i++) {
        for (let j = 0; j < geom.coordinates[i].length; j++) out.push(geom.coordinates[i][j]);
      }
      return out;
    }
    return [];
  }

  function buildFeatureShapes(THREE, geom, proj, opts) {
    const polys = extractPolygons(geom);
    if (!polys.length) return { shapes: [], outlines: [], centroid: [0, 0] };
    const tol = opts.simplifyTol ?? 0.022;
    const maxPts = opts.maxRingPts ?? 110;
    const minArea = opts.minArea ?? 0.0012;
    const shapes = [];
    const outlines = [];
    let bestArea = -1;
    let centroid = [0, 0];

    let fallbackPoly = null;
    let fallbackArea = -1;

    for (let p = 0; p < polys.length; p++) {
      const rings = polys[p];
      if (!Array.isArray(rings) || !rings.length) continue;
      // Project outer ring to 2D Shape space: (wx, -wz) so rotateX(-PI/2) lands at (wx, +y, +wz)
      const projOuter = [];
      for (let i = 0; i < rings[0].length; i++) {
        const wpt = proj.project(rings[0][i]);
        projOuter.push([wpt[0], -wpt[1]]);
      }
      let outer = simplifyRing(projOuter, tol, maxPts);
      if (!outer) {
        // Keep raw ring if simplification collapsed a tiny island/UT
        outer = simplifyRing(projOuter, 0, Math.min(36, maxPts));
      }
      if (!outer) continue;
      const area = ringSignedArea(outer);
      const absArea = Math.abs(area);
      if (absArea > fallbackArea) {
        fallbackArea = absArea;
        fallbackPoly = { outer: area < 0 ? outer.slice().reverse() : outer, absArea };
      }
      if (absArea < minArea) continue;
      if (area < 0) outer = outer.slice().reverse();

      const shape = new THREE.Shape();
      shape.moveTo(outer[0][0], outer[0][1]);
      for (let i = 1; i < outer.length; i++) shape.lineTo(outer[i][0], outer[i][1]);
      shape.closePath();

      // Track centroid of largest polygon ring
      if (absArea > bestArea) {
        bestArea = absArea;
        let sx = 0;
        let sy = 0;
        for (let i = 0; i < outer.length; i++) {
          sx += outer[i][0];
          sy += outer[i][1];
        }
        centroid = [sx / outer.length, -sy / outer.length];
      }

      outlines.push(outer);

      // Interior holes
      for (let h = 1; h < rings.length; h++) {
        const projHole = [];
        for (let i = 0; i < rings[h].length; i++) {
          const wpt = proj.project(rings[h][i]);
          projHole.push([wpt[0], -wpt[1]]);
        }
        let hole = simplifyRing(projHole, tol * 1.25, Math.min(64, maxPts));
        if (!hole) continue;
        const hArea = ringSignedArea(hole);
        if (Math.abs(hArea) < minArea * 1.4) continue;
        if (hArea > 0) hole = hole.slice().reverse();
        const path = new THREE.Path();
        path.moveTo(hole[0][0], hole[0][1]);
        for (let i = 1; i < hole.length; i++) path.lineTo(hole[i][0], hole[i][1]);
        path.closePath();
        shape.holes.push(path);
      }
      shapes.push(shape);
    }

    // Never drop tiny Union Territories / islands (e.g., Lakshadweep, Chandigarh, Daman & Diu):
    // fall back to largest ring or a crisp visible octagonal pad at centroid so all 36 states/UTs are clickable.
    if (!shapes.length && fallbackPoly) {
      let sx = 0;
      let sy = 0;
      const fo = fallbackPoly.outer;
      for (let i = 0; i < fo.length; i++) {
        sx += fo[i][0];
        sy += fo[i][1];
      }
      const cx = sx / fo.length;
      const cy = sy / fo.length;
      centroid = [cx, -cy];
      const useRing =
        fallbackPoly.absArea >= 0.00018
          ? fo
          : Array.from({ length: 8 }, (_, k) => {
              const ang = (k * Math.PI * 2) / 8;
              return [cx + Math.cos(ang) * 0.13, cy + Math.sin(ang) * 0.13];
            });
      const sh = new THREE.Shape();
      sh.moveTo(useRing[0][0], useRing[0][1]);
      for (let i = 1; i < useRing.length; i++) sh.lineTo(useRing[i][0], useRing[i][1]);
      sh.closePath();
      shapes.push(sh);
      outlines.push(useRing);
    }

    return { shapes, outlines, centroid };
  }

  function buildMeshesFromGeoJSON(THREE, fc, options) {
    const opts = options || {};
    const feats = (fc && fc.features) || [];
    const bbox = opts.bbox || computeBBox(fc);
    const proj = buildProjector(bbox, opts);
    const count = feats.length;
    const isDense = count > 140;
    const simplifyTol = opts.simplifyTol ?? (count > 350 ? 0.042 : count > 140 ? 0.032 : count > 50 ? 0.022 : 0.016);
    const maxRingPts = opts.maxRingPts ?? (count > 350 ? 48 : count > 140 ? 72 : 120);
    const useBevel = opts.bevelEnabled !== undefined ? Boolean(opts.bevelEnabled) : !isDense;
    const bevelSize = useBevel ? 0.014 : 0;
    const bevelThick = useBevel ? 0.018 : 0;

    const getColor = opts.getColor || (() => "#38bdf8");
    const getHeight = opts.getHeight || ((f) => 0.16 + terrainScoreFromProps(f.properties) * 1.45);
    const getOpacity = opts.getOpacity || (() => 0.94);

    const items = [];
    let totalVertices = 0;

    for (let i = 0; i < count; i++) {
      const feat = feats[i];
      if (!feat || !feat.geometry) continue;
      const built = buildFeatureShapes(THREE, feat.geometry, proj, {
        simplifyTol,
        maxRingPts,
        minArea: isDense ? 0.00055 : 0.0009,
      });
      if (!built.shapes.length) continue;

      let geom = null;
      try {
        // Unit depth = 1.0 so scale.y directly controls height for smooth 60fps morphing
        geom = new THREE.ExtrudeGeometry(built.shapes, {
          depth: 1.0,
          steps: 1,
          curveSegments: 1,
          bevelEnabled: useBevel,
          bevelThickness: bevelThick,
          bevelSize: bevelSize,
          bevelSegments: 1,
        });
      } catch (_err) {
        // Retry without bevel / holes on rare degenerate ring
        try {
          const cleanShapes = built.shapes.map((sh) => {
            const s2 = new THREE.Shape(sh.getPoints(1));
            return s2;
          });
          geom = new THREE.ExtrudeGeometry(cleanShapes, {
            depth: 1.0,
            steps: 1,
            curveSegments: 1,
            bevelEnabled: false,
          });
        } catch (_err2) {
          continue;
        }
      }
      geom.rotateX(-Math.PI / 2);
      geom.computeVertexNormals();
      if (geom.attributes && geom.attributes.position) {
        totalVertices += geom.attributes.position.count;
      }

      const colHex = getColor(feat, i) || "#38bdf8";
      const h = Math.max(0.06, Number(getHeight(feat, i)) || 0.35);
      const op = clamp(Number(getOpacity(feat, i)), 0.08, 1);

      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(colHex),
        roughness: 0.62,
        metalness: 0.08,
        flatShading: true,
        transparent: op < 0.99,
        opacity: op,
      });

      const mesh = new THREE.Mesh(geom, mat);
      mesh.scale.y = h;
      mesh.castShadow = !isDense;
      mesh.receiveShadow = true;
      mesh.userData = {
        kind: "feature",
        index: i,
        feature: feat,
        baseColor: new THREE.Color(colHex),
        targetColor: new THREE.Color(colHex),
        curHeight: h,
        targetHeight: h,
        centroid: built.centroid,
      };

      // Build crisp top-edge outline LineSegments positioned at y = h + 0.015
      const segPos = [];
      for (let o = 0; o < built.outlines.length; o++) {
        const ring = built.outlines[o];
        for (let k = 0; k < ring.length; k++) {
          const a = ring[k];
          const b = ring[(k + 1) % ring.length];
          segPos.push(a[0], 0, -a[1], b[0], 0, -b[1]);
        }
      }
      let borderLines = null;
      if (segPos.length >= 6) {
        const bGeo = new THREE.BufferGeometry();
        bGeo.setAttribute("position", new THREE.Float32BufferAttribute(segPos, 3));
        const bMat = new THREE.LineBasicMaterial({
          color: new THREE.Color(opts.borderColor || "#0b1322"),
          transparent: true,
          opacity: opts.borderOpacity ?? 0.62,
        });
        borderLines = new THREE.LineSegments(bGeo, bMat);
        borderLines.position.y = h + 0.014;
        borderLines.userData = { kind: "outline" };
      }

      items.push({
        index: i,
        feature: feat,
        mesh,
        borderLines,
        centroid: built.centroid,
      });
    }

    return { proj, items, totalVertices };
  }

  /* ==================== OVERLAY BUILDERS (RIVERS, FORESTS, BOUNDARY WALLS, MARKERS) ==================== */

  function buildStratifiedPlinth(THREE, halfW, halfD) {
    const group = new THREE.Group();
    const w = Math.max(4, halfW * 2 + 1.15);
    const d = Math.max(4, halfD * 2 + 1.15);
    const layers = [
      { y: -0.05, h: 0.1, color: "#2b4257" },
      { y: -0.18, h: 0.16, color: "#886946" },
      { y: -0.37, h: 0.22, color: "#b58d5f" },
      { y: -0.66, h: 0.36, color: "#3d4f63" },
      { y: -0.96, h: 0.24, color: "#1c2d3e" },
    ];
    for (let i = 0; i < layers.length; i++) {
      const l = layers[i];
      const geo = new THREE.BoxGeometry(w + i * 0.04, l.h, d + i * 0.04);
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(l.color),
        roughness: 0.85,
        metalness: 0.05,
        flatShading: true,
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.y = l.y;
      m.receiveShadow = i === 0;
      group.add(m);
    }
    return group;
  }

  function buildRiverGroup(THREE, fc, proj, liftY) {
    const group = new THREE.Group();
    const feats = (fc && fc.features) || [];
    const riverPos = [];
    const basinPos = [];
    const baseY = liftY || 0.72;

    for (let i = 0; i < feats.length; i++) {
      const f = feats[i];
      if (!f || !f.geometry) continue;
      const isBasin = f.properties && f.properties.layer === "wris_subbasin";
      const lines = extractLines(f.geometry);
      for (let l = 0; l < lines.length; l++) {
        const pts = simplifyLine(
          lines[l].map((pt) => proj.project(pt)),
          isBasin ? 0.045 : 0.025,
          120
        );
        if (!pts) continue;
        if (isBasin) {
          for (let k = 0; k < pts.length - 1; k++) {
            basinPos.push(pts[k][0], baseY - 0.08, pts[k][1], pts[k + 1][0], baseY - 0.08, pts[k + 1][1]);
          }
        } else {
          // Build crisp 3D cyan ribbon quads along the river polyline
          const halfRibbon = 0.048;
          for (let k = 0; k < pts.length - 1; k++) {
            const ax = pts[k][0];
            const az = pts[k][1];
            const bx = pts[k + 1][0];
            const bz = pts[k + 1][1];
            const dx = bx - ax;
            const dz = bz - az;
            const len = Math.hypot(dx, dz) || 1;
            const nx = (-dz / len) * halfRibbon;
            const nz = (dx / len) * halfRibbon;
            const y = baseY;
            riverPos.push(
              ax - nx, y, az - nz,
              bx - nx, y, bz - nz,
              bx + nx, y, bz + nz,
              bx + nx, y, bz + nz,
              ax + nx, y, az + nz,
              ax - nx, y, az - nz
            );
          }
        }
      }
    }

    if (riverPos.length >= 9) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(riverPos, 3));
      geo.computeVertexNormals();
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
      });
      group.add(new THREE.Mesh(geo, mat));
    }
    if (basinPos.length >= 6) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(basinPos, 3));
      const mat = new THREE.LineBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.55 });
      group.add(new THREE.LineSegments(geo, mat));
    }
    return group;
  }

  function buildForestGroup(THREE, fc, proj, liftY) {
    const group = new THREE.Group();
    const feats = (fc && fc.features) || [];
    const baseY = liftY || 0.65;
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0x15803d,
      roughness: 0.78,
      metalness: 0.04,
      transparent: true,
      opacity: 0.68,
      flatShading: true,
    });
    const treePositions = [];

    for (let i = 0; i < feats.length; i++) {
      const f = feats[i];
      if (!f || !f.geometry) continue;
      const built = buildFeatureShapes(THREE, f.geometry, proj, {
        simplifyTol: 0.036,
        maxRingPts: 64,
        minArea: 0.001,
      });
      if (!built.shapes.length) continue;
      try {
        const geo = new THREE.ExtrudeGeometry(built.shapes, {
          depth: 0.14,
          steps: 1,
          curveSegments: 1,
          bevelEnabled: false,
        });
        geo.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(geo, canopyMat);
        m.position.y = baseY;
        group.add(m);
        treePositions.push(built.centroid);
      } catch (_err) {
        // skip degenerate forest sliver
      }
    }

    // Add miniature pine cones on protected wildlife cores
    if (treePositions.length) {
      const coneGeo = new THREE.ConeGeometry(0.11, 0.34, 6);
      const coneMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.72, flatShading: true });
      const capped = treePositions.slice(0, 75);
      for (let i = 0; i < capped.length; i++) {
        const pt = capped[i];
        const tree = new THREE.Mesh(coneGeo, coneMat);
        tree.position.set(pt[0], baseY + 0.28, pt[1]);
        group.add(tree);
      }
    }
    return group;
  }

  function buildBoundaryRidges(THREE, fc, proj, baseY) {
    const group = new THREE.Group();
    const pickables = [];
    const feats = (fc && fc.features) || [];
    const y0 = baseY || 0.35;

    for (let i = 0; i < feats.length; i++) {
      const f = feats[i];
      if (!f || !f.geometry) continue;
      const p = f.properties || {};
      const lines = extractLines(f.geometry);
      const barrierAff = Number(p.avg_barrier_affinity || 0);
      const deltaJ = Number(p.delta_j || 12);
      const wallH = clamp(0.24 + Math.min(0.68, deltaJ / 70) + barrierAff * 0.26, 0.24, 1.05);
      const isStrong = barrierAff >= 0.4 || deltaJ >= 22;

      const verts = [];
      for (let l = 0; l < lines.length; l++) {
        const pts = simplifyLine(
          lines[l].map((pt) => proj.project(pt)),
          0.025,
          90
        );
        if (!pts) continue;
        for (let k = 0; k < pts.length - 1; k++) {
          const ax = pts[k][0];
          const az = pts[k][1];
          const bx = pts[k + 1][0];
          const bz = pts[k + 1][1];
          const topY = y0 + wallH;
          verts.push(
            ax, y0, az,
            bx, y0, bz,
            bx, topY, bz,
            bx, topY, bz,
            ax, topY, az,
            ax, y0, az
          );
        }
      }
      if (verts.length < 9) continue;

      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
      geo.computeVertexNormals();
      const col = p.wall_color || (isStrong ? 0xf97316 : 0xfbbf24);
      const emi = p.wall_emissive || (isStrong ? 0x7c2d12 : 0x713f12);
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(col),
        emissive: new THREE.Color(emi),
        emissiveIntensity: 0.48,
        roughness: 0.4,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData = {
        kind: "boundary",
        props: p,
        feature: f,
        baseColor: new THREE.Color(col),
      };
      group.add(mesh);
      pickables.push(mesh);
    }
    return { group, pickables };
  }

  function buildComparisonLines(THREE, fc, proj, liftY) {
    const feats = (fc && fc.features) || [];
    const pos = [];
    const y = liftY || 1.25;
    for (let i = 0; i < feats.length; i++) {
      const f = feats[i];
      if (!f || !f.geometry) continue;
      const lines = extractLines(f.geometry);
      for (let l = 0; l < lines.length; l++) {
        const pts = simplifyLine(
          lines[l].map((pt) => proj.project(pt)),
          0.032,
          96
        );
        if (!pts) continue;
        for (let k = 0; k < pts.length - 1; k++) {
          pos.push(pts[k][0], y, pts[k][1], pts[k + 1][0], y, pts[k + 1][1]);
        }
      }
    }
    if (pos.length < 6) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.88 });
    return new THREE.LineSegments(geo, mat);
  }

  function buildMarkersGroup(THREE, markers, proj, defaultY) {
    const group = new THREE.Group();
    if (!Array.isArray(markers) || !markers.length) return group;
    const baseY = defaultY || 0.85;
    for (let i = 0; i < markers.length; i++) {
      const mk = markers[i];
      if (!mk || !Array.isArray(mk.coord)) continue;
      const wp = proj.project(mk.coord);
      const y = typeof mk.y === "number" ? mk.y : baseY;
      const color = mk.color || "#fbbf24";
      const kind = mk.kind || "hub";
      const h = mk.height || 0.38;

      if (kind === "school" || kind === "mandi" || kind === "clinic") {
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, h, 0.24),
          new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.55 })
        );
        body.position.set(wp[0], y + h * 0.5, wp[1]);
        const roof = new THREE.Mesh(
          new THREE.ConeGeometry(0.24, 0.22, 4),
          new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.45 })
        );
        roof.rotation.y = Math.PI * 0.25;
        roof.position.set(wp[0], y + h + 0.11, wp[1]);
        group.add(body, roof);
      } else {
        const pin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.14, h, 8),
          new THREE.MeshStandardMaterial({
            color: new THREE.Color(color),
            emissive: new THREE.Color(color),
            emissiveIntensity: 0.35,
            roughness: 0.35,
          })
        );
        pin.position.set(wp[0], y + h * 0.5, wp[1]);
        group.add(pin);
      }
    }
    return group;
  }

  function disposeObjectTree(obj) {
    if (!obj) return;
    obj.traverse((child) => {
      if (child.geometry && typeof child.geometry.dispose === "function") {
        child.geometry.dispose();
      }
      if (child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (let i = 0; i < mats.length; i++) {
          if (mats[i] && typeof mats[i].dispose === "function") mats[i].dispose();
        }
      }
    });
  }

  /* ==================== INTERACTIVE 3D GIS STAGE CONTROLLER ==================== */

  function createStage(containerEl, options) {
    const opts = options || {};
    const captureWheel = opts.captureWheel !== undefined ? Boolean(opts.captureWheel) : true;
    const showHud = opts.showHud !== false;
    const showPlinth = opts.showPlinth !== false;
    const heightModes = Array.isArray(opts.heightModes) ? opts.heightModes : [];
    let activeHeightMode = opts.defaultHeightMode || (heightModes[0] && heightModes[0].id) || "terrain";

    const st = {
      destroyed: false,
      ready: false,
      visible: true,
      THREE: null,
      renderer: null,
      scene: null,
      camera: null,
      rootGroup: null,
      plinthGroup: null,
      featuresGroup: null,
      overlaysGroup: null,
      items: [],
      featureMeshes: [],
      boundaryMeshes: [],
      proj: null,
      maxFeatureH: 1.4,
      yaw: opts.yaw ?? -0.28,
      pitch: opts.pitch ?? 0.76,
      zoom: opts.zoom ?? 1.0,
      panX: 0,
      panZ: 0,
      overhead: false,
      hovered: null,
      selectedIndex: -1,
      dirty: true,
      tweenActive: false,
      tweenStart: 0,
      tweenDur: 360,
      rafId: 0,
      pendingQueue: [],
      onFeatureClick: opts.onFeatureClick || null,
      onBoundaryClick: opts.onBoundaryClick || null,
      onHeightModeChange: opts.onHeightModeChange || null,
      getTooltipHtml: opts.getTooltipHtml || null,
      getBoundaryTooltipHtml: opts.getBoundaryTooltipHtml || null,
      onFallback: opts.onFallback || null,
    };

    // Build DOM skeleton inside containerEl (preserving an explicit options.canvas if provided)
    const adoptedCanvas = opts.canvas || null;
    if (adoptedCanvas && adoptedCanvas.parentElement === containerEl) {
      containerEl.removeChild(adoptedCanvas);
    }
    containerEl.innerHTML = "";
    containerEl.classList.add("gis3d-host");

    const canvas = adoptedCanvas || document.createElement("canvas");
    canvas.classList.add("gis3d-canvas");
    canvas.setAttribute("aria-label", opts.ariaLabel || "Interactive 3D GIS Map");
    containerEl.appendChild(canvas);

    const tooltip = document.createElement("div");
    tooltip.className = "gis3d-tooltip hidden";
    containerEl.appendChild(tooltip);

    let hudEl = null;
    let camBtn = null;
    let heightSel = null;
    if (showHud) {
      hudEl = document.createElement("div");
      hudEl.className = "gis3d-hud";
      const heightHtml = heightModes.length
        ? `<select class="gis3d-select" aria-label="3D extrusion height metric">${heightModes
            .map((m) => `<option value="${escHtml(m.id)}"${m.id === activeHeightMode ? " selected" : ""}>Height: ${escHtml(m.label)}</option>`)
            .join("")}</select>`
        : "";
      hudEl.innerHTML = `
        <div class="gis3d-hud-row">
          <button type="button" class="gis3d-btn" data-act="toggle-cam" title="Toggle Oblique 3D / Top-Down">Top-Down</button>
          <button type="button" class="gis3d-btn" data-act="zoom-in" aria-label="Zoom in 3D">+</button>
          <button type="button" class="gis3d-btn" data-act="zoom-out" aria-label="Zoom out 3D">−</button>
          <button type="button" class="gis3d-btn" data-act="reset" title="Reset 3D camera">↺ Reset</button>
          ${heightHtml}
        </div>
        <div class="gis3d-hint">${escHtml(opts.hintText || "Drag to rotate · Shift+drag pan · Click to inspect")}</div>
      `;
      containerEl.appendChild(hudEl);
      camBtn = hudEl.querySelector('[data-act="toggle-cam"]');
      heightSel = hudEl.querySelector("select.gis3d-select");

      hudEl.addEventListener("click", (ev) => {
        const btn = ev.target && ev.target.closest && ev.target.closest("[data-act]");
        if (!btn) return;
        ev.stopPropagation();
        const act = btn.getAttribute("data-act");
        if (act === "toggle-cam") {
          st.overhead = !st.overhead;
          if (camBtn) camBtn.textContent = st.overhead ? "3D Relief" : "Top-Down";
          st.dirty = true;
          scheduleRender();
        } else if (act === "zoom-in") {
          st.zoom = clamp(st.zoom * 1.18, 0.55, 3.2);
          st.dirty = true;
          scheduleRender();
        } else if (act === "zoom-out") {
          st.zoom = clamp(st.zoom / 1.18, 0.55, 3.2);
          st.dirty = true;
          scheduleRender();
        } else if (act === "reset") {
          st.overhead = false;
          st.yaw = opts.yaw ?? -0.28;
          st.pitch = opts.pitch ?? 0.76;
          st.zoom = opts.zoom ?? 1.0;
          st.panX = 0;
          st.panZ = 0;
          if (camBtn) camBtn.textContent = "Top-Down";
          st.dirty = true;
          scheduleRender();
        }
      });

      if (heightSel) {
        heightSel.addEventListener("change", () => {
          activeHeightMode = heightSel.value;
          if (st.onHeightModeChange) st.onHeightModeChange(activeHeightMode);
        });
      }
    }

    function updateCamera(w, h) {
      if (!st.camera || !st.renderer) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const pw = Math.max(1, Math.floor(w * dpr));
      const ph = Math.max(1, Math.floor(h * dpr));
      if (canvas.width !== pw || canvas.height !== ph) {
        st.renderer.setSize(w, h, false);
        st.renderer.setPixelRatio(dpr);
      }

      const yaw = st.overhead ? 0 : st.yaw;
      const pitch = st.overhead ? 1.54 : st.pitch;
      const hw = st.proj ? st.proj.halfW : 7.5;
      const hd = st.proj ? st.proj.halfD : 5.2;
      const aspect = Math.max(0.4, w / Math.max(1, h));
      const baseSpan =
        Math.max(
          (hw * 2.15 * Math.cos(yaw) + hd * 2.15 * Math.abs(Math.sin(yaw))) / aspect,
          hd * 2.25 * Math.sin(pitch) + hw * 1.45 * Math.abs(Math.sin(yaw)) * Math.sin(pitch) + 3.4 * Math.cos(pitch)
        ) / st.zoom;
      const frustumH = Math.max(3.5, baseSpan);
      const frustumW = frustumH * aspect;

      st.camera.left = -frustumW * 0.5;
      st.camera.right = frustumW * 0.5;
      st.camera.top = frustumH * 0.5;
      st.camera.bottom = -frustumH * 0.5;

      const dist = 28;
      st.camera.position.set(
        st.panX + dist * Math.cos(pitch) * Math.sin(yaw),
        dist * Math.sin(pitch) + 0.5,
        st.panZ + dist * Math.cos(pitch) * Math.cos(yaw)
      );
      st.camera.lookAt(st.panX, 0.45, st.panZ);
      st.camera.updateProjectionMatrix();
    }

    function renderFrame(now) {
      st.rafId = 0;
      if (st.destroyed || !st.ready || !st.visible) return;
      const w = containerEl.clientWidth || 640;
      const h = containerEl.clientHeight || 420;
      if (w < 8 || h < 8) return;

      if (st.tweenActive) {
        const elapsed = Math.max(0, (now || performance.now()) - st.tweenStart);
        const rawT = clamp(elapsed / st.tweenDur, 0, 1);
        const ease = 1 - Math.pow(1 - rawT, 3);
        let maxH = 0.25;
        for (let i = 0; i < st.items.length; i++) {
          const it = st.items[i];
          const ud = it.mesh.userData;
          const nh = lerp(ud.startHeight ?? ud.curHeight, ud.targetHeight, ease);
          ud.curHeight = nh;
          it.mesh.scale.y = nh;
          if (nh > maxH) maxH = nh;
          if (it.borderLines) it.borderLines.position.y = nh + 0.015;
          if (ud.startColor && ud.targetColor) {
            it.mesh.material.color.copy(ud.startColor).lerp(ud.targetColor, ease);
            ud.baseColor.copy(it.mesh.material.color);
          }
        }
        st.maxFeatureH = maxH;
        if (rawT >= 1) {
          st.tweenActive = false;
        }
        st.dirty = true;
      }

      if (st.dirty) {
        updateCamera(w, h);
        st.renderer.render(st.scene, st.camera);
        st.dirty = false;
      }

      if (st.tweenActive) {
        st.rafId = requestAnimationFrame(renderFrame);
      }
    }

    function scheduleRender() {
      if (st.destroyed || !st.ready || !st.visible || st.rafId) return;
      st.rafId = requestAnimationFrame(renderFrame);
    }

    // Pointer drag / pan / hover / click picking
    const raycaster = { instance: null, ndc: null };
    let dragState = null;

    function getPickHit(ev) {
      if (!st.ready || !st.THREE || !st.camera) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return null;
      if (!raycaster.instance) {
        raycaster.instance = new st.THREE.Raycaster();
        raycaster.ndc = new st.THREE.Vector2();
      }
      raycaster.ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      raycaster.ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.instance.setFromCamera(raycaster.ndc, st.camera);

      // Check glowing 3D "Why This Boundary?" walls first
      if (st.boundaryMeshes.length) {
        const bHits = raycaster.instance.intersectObjects(st.boundaryMeshes, false);
        if (bHits.length) return { kind: "boundary", mesh: bHits[0].object, rect };
      }
      if (st.featureMeshes.length) {
        const fHits = raycaster.instance.intersectObjects(st.featureMeshes, false);
        if (fHits.length) return { kind: "feature", mesh: fHits[0].object, rect };
      }
      return null;
    }

    function applyHoverVisual(nextMesh) {
      if (st.hovered === nextMesh) return;
      if (st.hovered && st.hovered.material) {
        if (st.hovered.userData.kind === "feature") {
          const isSel = st.hovered.userData.index === st.selectedIndex;
          st.hovered.material.emissive.setHex(isSel ? 0x1e3a5f : 0x000000);
          st.hovered.material.emissiveIntensity = isSel ? 0.45 : 0;
        } else if (st.hovered.userData.kind === "boundary") {
          st.hovered.material.emissiveIntensity = 0.48;
        }
      }
      st.hovered = nextMesh;
      if (st.hovered && st.hovered.material) {
        if (st.hovered.userData.kind === "feature") {
          st.hovered.material.emissive.setHex(0x38bdf8);
          st.hovered.material.emissiveIntensity = 0.35;
        } else if (st.hovered.userData.kind === "boundary") {
          st.hovered.material.emissiveIntensity = 0.95;
        }
      }
      st.dirty = true;
      scheduleRender();
    }

    canvas.addEventListener("pointerdown", (ev) => {
      if (!st.ready) return;
      if (canvas.setPointerCapture) {
        try {
          canvas.setPointerCapture(ev.pointerId);
        } catch (_e) {
          // ignore in synthetic tests
        }
      }
      dragState = {
        startX: ev.clientX,
        startY: ev.clientY,
        yaw: st.yaw,
        pitch: st.pitch,
        panX: st.panX,
        panZ: st.panZ,
        isPan: ev.shiftKey || ev.button === 2,
        moved: false,
      };
    });

    canvas.addEventListener("pointermove", (ev) => {
      if (!st.ready) return;
      if (dragState) {
        const dx = ev.clientX - dragState.startX;
        const dy = ev.clientY - dragState.startY;
        if (Math.hypot(dx, dy) > 4) dragState.moved = true;
        if (dragState.isPan) {
          const k = 0.018 / st.zoom;
          st.panX = clamp(dragState.panX - dx * k, -9, 9);
          st.panZ = clamp(dragState.panZ - dy * k, -7, 7);
        } else if (!st.overhead) {
          st.yaw = clamp(dragState.yaw - dx * 0.006, -1.25, 1.25);
          st.pitch = clamp(dragState.pitch + dy * 0.0055, 0.32, 1.48);
        }
        tooltip.classList.add("hidden");
        st.dirty = true;
        scheduleRender();
        return;
      }

      const hit = getPickHit(ev);
      if (!hit) {
        applyHoverVisual(null);
        canvas.style.cursor = st.overhead ? "default" : "grab";
        tooltip.classList.add("hidden");
        return;
      }
      applyHoverVisual(hit.mesh);
      canvas.style.cursor = "pointer";

      let html = "";
      if (hit.kind === "boundary") {
        const p = hit.mesh.userData.props || {};
        html = st.getBoundaryTooltipHtml
          ? st.getBoundaryTooltipHtml(p)
          : `<strong>Why this line?</strong> ${escHtml(p.seat_a_name || "")} ↔ ${escHtml(p.seat_b_name || "")}<br>ΔJ = +${escHtml(p.delta_j ?? "")}`;
      } else {
        const f = hit.mesh.userData.feature;
        const p = (f && f.properties) || {};
        html = st.getTooltipHtml
          ? st.getTooltipHtml(f)
          : `<strong>${escHtml(p.display_name || p.district_name || p.name || "Unit")}</strong>`;
      }
      if (html) {
        tooltip.innerHTML = html;
        tooltip.classList.remove("hidden");
        const tx = clamp(ev.clientX - hit.rect.left + 14, 8, Math.max(12, hit.rect.width - 230));
        const ty = clamp(ev.clientY - hit.rect.top - 12, 8, Math.max(12, hit.rect.height - 76));
        tooltip.style.left = `${tx}px`;
        tooltip.style.top = `${ty}px`;
      }
    });

    canvas.addEventListener("pointerup", (ev) => {
      if (!dragState) return;
      const wasDrag = dragState.moved;
      dragState = null;
      if (wasDrag) return;
      const hit = getPickHit(ev);
      if (!hit) return;
      if (hit.kind === "boundary") {
        if (st.onBoundaryClick) st.onBoundaryClick(hit.mesh.userData.props, hit.mesh.userData.feature);
      } else {
        st.selectedIndex = hit.mesh.userData.index;
        applySelectedEmissive();
        if (st.onFeatureClick) st.onFeatureClick(hit.mesh.userData.feature, hit.mesh.userData.index);
      }
    });

    canvas.addEventListener("pointerleave", () => {
      dragState = null;
      applyHoverVisual(null);
      tooltip.classList.add("hidden");
    });

    canvas.addEventListener("contextmenu", (ev) => ev.preventDefault());

    canvas.addEventListener(
      "wheel",
      (ev) => {
        if (!st.ready) return;
        if (!captureWheel && !ev.ctrlKey && !ev.metaKey) return;
        ev.preventDefault();
        const factor = ev.deltaY < 0 ? 1.12 : 0.89;
        st.zoom = clamp(st.zoom * factor, 0.55, 3.2);
        st.dirty = true;
        scheduleRender();
      },
      { passive: false }
    );

    canvas.addEventListener("webglcontextlost", (ev) => {
      ev.preventDefault();
      st.ready = false;
      if (st.onFallback) st.onFallback("webglcontextlost");
    });

    function applySelectedEmissive() {
      for (let i = 0; i < st.items.length; i++) {
        const m = st.items[i].mesh;
        const isSel = i === st.selectedIndex;
        m.material.emissive.setHex(isSel ? 0x1e3a5f : 0x000000);
        m.material.emissiveIntensity = isSel ? 0.55 : 0;
      }
      st.dirty = true;
      scheduleRender();
    }

    function runWhenReady(fn) {
      if (st.destroyed) return;
      if (st.ready) {
        fn();
      } else {
        st.pendingQueue.push(fn);
      }
    }

    let resizeObs = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObs = new ResizeObserver(() => {
        st.dirty = true;
        scheduleRender();
      });
      resizeObs.observe(containerEl);
    }

    // Boot Three.js lazily
    if (!isWebGLAvailable()) {
      if (st.onFallback) st.onFallback("no-webgl");
    } else {
      loadThree()
        .then((THREE) => {
          if (st.destroyed) return;
          st.THREE = THREE;
          const renderer = new THREE.WebGLRenderer({
            canvas,
            alpha: true,
            antialias: true,
            powerPreference: "high-performance",
          });
          renderer.shadowMap.enabled = true;
          renderer.shadowMap.type = THREE.PCFSoftShadowMap;
          st.renderer = renderer;

          const scene = new THREE.Scene();
          const sun = new THREE.DirectionalLight(0xfff1d6, 2.05);
          sun.position.set(-10, 18, 9);
          sun.castShadow = true;
          sun.shadow.mapSize.set(1024, 1024);
          sun.shadow.camera.left = -12;
          sun.shadow.camera.right = 12;
          sun.shadow.camera.top = 12;
          sun.shadow.camera.bottom = -12;
          sun.shadow.bias = -0.0004;
          scene.add(sun);
          scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x334155, 1.38));
          const rim = new THREE.DirectionalLight(0x7dd3fc, 0.55);
          rim.position.set(11, 7, -10);
          scene.add(rim);

          const rootGroup = new THREE.Group();
          const plinthGroup = new THREE.Group();
          const featuresGroup = new THREE.Group();
          const overlaysGroup = new THREE.Group();
          rootGroup.add(plinthGroup, featuresGroup, overlaysGroup);
          scene.add(rootGroup);

          st.scene = scene;
          st.rootGroup = rootGroup;
          st.plinthGroup = plinthGroup;
          st.featuresGroup = featuresGroup;
          st.overlaysGroup = overlaysGroup;
          st.camera = new THREE.OrthographicCamera(-10, 10, 7, -7, 0.1, 120);
          st.ready = true;

          while (st.pendingQueue.length) {
            const job = st.pendingQueue.shift();
            try {
              job();
            } catch (_e) {
              // keep stage resilient
            }
          }
          st.dirty = true;
          scheduleRender();
        })
        .catch(() => {
          if (st.onFallback) st.onFallback("three-load-failed");
        });
    }

    function clearGroup(grp) {
      if (!grp) return;
      while (grp.children.length) {
        const ch = grp.children[0];
        grp.remove(ch);
        disposeObjectTree(ch);
      }
    }

    const overlayChildren = { rivers: null, forests: null, boundaries: null, compare: null, markers: null };

    function replaceOverlay(key, nextObj) {
      if (!st.overlaysGroup) return;
      if (overlayChildren[key]) {
        st.overlaysGroup.remove(overlayChildren[key]);
        disposeObjectTree(overlayChildren[key]);
        overlayChildren[key] = null;
      }
      if (key === "boundaries") st.boundaryMeshes = [];
      if (nextObj) {
        st.overlaysGroup.add(nextObj);
        overlayChildren[key] = nextObj;
      }
      st.dirty = true;
      scheduleRender();
    }

    const api = {
      getHeightMode() {
        return activeHeightMode;
      },
      setHeightMode(mode) {
        activeHeightMode = mode;
        if (heightSel && heightSel.value !== mode) heightSel.value = mode;
      },
      setGeoJSON(fc, buildOpts) {
        runWhenReady(() => {
          const bOpts = Object.assign({ isGeo: opts.isGeo !== false }, buildOpts || {});
          clearGroup(st.featuresGroup);
          clearGroup(st.plinthGroup);
          st.items = [];
          st.featureMeshes = [];
          st.hovered = null;
          st.selectedIndex = -1;

          const built = buildMeshesFromGeoJSON(st.THREE, fc, bOpts);
          st.proj = built.proj;
          st.items = built.items;

          if (showPlinth && st.proj) {
            st.plinthGroup.add(buildStratifiedPlinth(st.THREE, st.proj.halfW, st.proj.halfD));
          }

          let maxH = 0.25;
          for (let i = 0; i < built.items.length; i++) {
            const it = built.items[i];
            st.featuresGroup.add(it.mesh);
            if (it.borderLines) st.featuresGroup.add(it.borderLines);
            st.featureMeshes.push(it.mesh);
            if (it.mesh.userData.curHeight > maxH) maxH = it.mesh.userData.curHeight;
          }
          st.maxFeatureH = maxH;
          st.dirty = true;
          scheduleRender();
        });
      },
      updateFeaturesStyle(styleOpts) {
        runWhenReady(() => {
          const s = styleOpts || {};
          const getColor = s.getColor;
          const getHeight = s.getHeight;
          const getOpacity = s.getOpacity;
          const animate = s.animate !== false;
          const now = typeof performance !== "undefined" ? performance.now() : Date.now();

          for (let i = 0; i < st.items.length; i++) {
            const it = st.items[i];
            const ud = it.mesh.userData;
            if (getColor) {
              const colHex = getColor(it.feature, it.index) || "#38bdf8";
              ud.startColor = it.mesh.material.color.clone();
              ud.targetColor = new st.THREE.Color(colHex);
              if (!animate) {
                it.mesh.material.color.copy(ud.targetColor);
                ud.baseColor.copy(ud.targetColor);
              }
            }
            if (getHeight) {
              const nextH = Math.max(0.06, Number(getHeight(it.feature, it.index)) || 0.3);
              ud.startHeight = ud.curHeight;
              ud.targetHeight = nextH;
              if (!animate) {
                ud.curHeight = nextH;
                it.mesh.scale.y = nextH;
                if (it.borderLines) it.borderLines.position.y = nextH + 0.015;
              }
            }
            if (getOpacity) {
              const op = clamp(Number(getOpacity(it.feature, it.index)), 0.08, 1);
              it.mesh.material.opacity = op;
              it.mesh.material.transparent = op < 0.99;
            }
          }
          if (animate && (getColor || getHeight)) {
            st.tweenStart = now;
            st.tweenDur = s.durationMs || 360;
            st.tweenActive = true;
          }
          st.dirty = true;
          scheduleRender();
        });
      },
      setRivers(fc) {
        runWhenReady(() => {
          if (!fc || !st.proj) return replaceOverlay("rivers", null);
          replaceOverlay("rivers", buildRiverGroup(st.THREE, fc, st.proj, Math.min(1.65, st.maxFeatureH * 0.72 + 0.22)));
        });
      },
      setForests(fc) {
        runWhenReady(() => {
          if (!fc || !st.proj) return replaceOverlay("forests", null);
          replaceOverlay("forests", buildForestGroup(st.THREE, fc, st.proj, Math.min(1.55, st.maxFeatureH * 0.65 + 0.14)));
        });
      },
      setBoundaries(fc) {
        runWhenReady(() => {
          if (!fc || !st.proj) return replaceOverlay("boundaries", null);
          const built = buildBoundaryRidges(st.THREE, fc, st.proj, Math.min(1.35, st.maxFeatureH * 0.58 + 0.14));
          replaceOverlay("boundaries", built.group);
          st.boundaryMeshes = built.pickables;
        });
      },
      setComparisonOutlines(fc) {
        runWhenReady(() => {
          if (!fc || !st.proj) return replaceOverlay("compare", null);
          replaceOverlay("compare", buildComparisonLines(st.THREE, fc, st.proj, st.maxFeatureH + 0.08));
        });
      },
      setMarkers(list) {
        runWhenReady(() => {
          if (!list || !list.length || !st.proj) return replaceOverlay("markers", null);
          replaceOverlay("markers", buildMarkersGroup(st.THREE, list, st.proj, st.maxFeatureH * 0.75 + 0.12));
        });
      },
      highlightFeature(matchFn) {
        runWhenReady(() => {
          let found = -1;
          for (let i = 0; i < st.items.length; i++) {
            if (matchFn && matchFn(st.items[i].feature, i)) {
              found = i;
              break;
            }
          }
          st.selectedIndex = found;
          applySelectedEmissive();
        });
      },
      setVisible(v) {
        st.visible = Boolean(v);
        if (st.visible) {
          st.dirty = true;
          scheduleRender();
        } else if (st.rafId) {
          cancelAnimationFrame(st.rafId);
          st.rafId = 0;
        }
      },
      setCamera(camOpts) {
        if (!camOpts) return;
        if (typeof camOpts.yaw === "number") st.yaw = camOpts.yaw;
        if (typeof camOpts.pitch === "number") st.pitch = camOpts.pitch;
        if (typeof camOpts.zoom === "number") st.zoom = camOpts.zoom;
        if (typeof camOpts.overhead === "boolean") {
          st.overhead = camOpts.overhead;
          if (camBtn) camBtn.textContent = st.overhead ? "3D Relief" : "Top-Down";
        }
        st.dirty = true;
        scheduleRender();
      },
      resize() {
        st.dirty = true;
        scheduleRender();
      },
      getProjector() {
        return st.proj;
      },
      destroy() {
        st.destroyed = true;
        if (st.rafId) cancelAnimationFrame(st.rafId);
        if (resizeObs) resizeObs.disconnect();
        clearGroup(st.featuresGroup);
        clearGroup(st.plinthGroup);
        clearGroup(st.overlaysGroup);
        if (st.renderer && typeof st.renderer.dispose === "function") {
          st.renderer.dispose();
        }
        containerEl.innerHTML = "";
      },
    };

    return api;
  }

  global.IODGis3D = {
    loadThree,
    isWebGLAvailable,
    simplifyRing,
    simplifyLine,
    terrainScoreFromProps,
    computeBBox,
    buildProjector,
    buildMeshesFromGeoJSON,
    createStage,
  };
})(typeof window !== "undefined" ? window : globalThis);
