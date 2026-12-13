// A fictional valley. Both renderers use the same banks, roads and boundary.
export const sites = [
  [-5, 1.45],
  [-1.55, -1.1],
  [5, 1.15],
];
export const river = (z) => 1.1 + 0.81 * Math.sin(z * 1.13) - z * 0.28;
export const border = (z, together) => (together ? 6.58 + 0.34 * Math.cos(z * 1.4) : river(z));
export const roads = [
  [sites[0], [-4.4, 1.8], [-3.85, 1.1], [-3.74, 0.28], [-3.22, -0.3], [-2.2, -0.64], sites[1]],
  [
    sites[2],
    [4.42, 1.6],
    [3.65, 1.07],
    [3.26, 0.33],
    [2.65, 0],
    [2.05, 0],
    [0.15, 0],
    [-0.53, 0],
    [-1.1, -0.45],
    sites[1],
  ],
];
const { sin, cos, abs, exp, max, min, PI } = Math;
const peak = (x, z, cx, cz, width, height) => height * max(0, 1 - Math.hypot(x - cx, z - cz) / width);
function elevation(x, z) {
  const distance = abs(x - river(z));
  const highlands = max(
    peak(x, z, -6.5, -3.1, 3.2, 2.45),
    peak(x, z, -4.45, -3.96, 3.25, 3.35),
    peak(x, z, -2.4, -4.1, 2.4, 1.85),
    peak(x, z, 4.7, -4.05, 3.1, 2.3),
    peak(x, z, 6.8, -3.25, 2.65, 2.9),
    peak(x, z, -7.9, 3.5, 2.3, 1.15),
    peak(x, z, 7.7, 4.4, 2.6, 1.25),
  );
  const noise = sin(x * 3 + z * 2) * cos(z * 4) * 0.12 + sin(13 * x + 21 * z) * 0.042;
  const plain = 0.25 + 0.036 * sin(z * 2 + x) + 0.035 * cos(x * 2 - z);
  return (
    min(1, max(0, (distance - 0.42) * 3.5)) *
    (plain + highlands * (1 + noise) + 0.1 * exp(-((x + 6) ** 2 + z * z)))
  );
}

// Batch the small buildings, pines and terraces into a single static mesh.
export function createValley(T, canvas) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-9, 9, 6, -6, 0.1, 100);
  const sun = new T.DirectionalLight(0xffefcf, 2.25);
  sun.position.set(-7, 12, 4);
  scene.add(sun, new T.HemisphereLight(0xf1fcff, 0xb5c1ed, 1.85));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 0.1, far: 32 });
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.025;

  let seed = 7382;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const choose = (a) => a[Math.floor(random() * a.length)];
  const lit = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide });
  const positions = [],
    colors = [];
  const color = new T.Color();
  function tri(a, b, c, fill, tone = 1) {
    positions.push(...a, ...b, ...c);
    color.set(fill).multiplyScalar(tone);
    for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b);
  }
  function quad(a, b, c, d, fill) {
    tri(a, b, c, fill);
    tri(c, d, a, fill);
  }
  function batch() {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    positions.length = colors.length = 0;
    const mesh = new T.Mesh(geo, lit);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }
  function box(x, y, z, w, h, d, fill) {
    const ring = (level) => [
      [x - w / 2, level, z - d / 2],
      [x + w / 2, level, z - d / 2],
      [x + w / 2, level, z + d / 2],
      [x - w / 2, level, z + d / 2],
    ];
    const low = ring(y),
      top = ring(y + h);
    quad(...top, fill);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      quad(low[i], low[j], top[j], top[i], fill);
    }
  }
  function cone(x, y, z, r, h, fill) {
    const point = (a) => [x + r * cos(a), y, z + r * sin(a)];
    for (let i = 0; i < 7; i++) tri(point((i * PI * 2) / 7), point(((i + 1) * PI * 2) / 7), [x, y + h, z], fill);
  }
  // Each row conforms to the river. The cut edges expose layers of rock and soil.
  function cliff(a, b) {
    for (const [depth, fill] of [
      [-0.16, "#886946"],
      [-0.31, "#b58d5f"],
      [-0.8, "#425365"],
      [-1, "#24394a"],
    ]) {
      const c = [b[0], depth, b[2]],
        d = [a[0], depth, a[2]];
      quad(a, b, c, d, fill);
      a = d;
      b = c;
    }
  }
  let prev;
  for (let j = 0; j <= 64; j++) {
    const z = j / 6.4 - 5,
      mid = river(z);
    const row = [];
    for (let i = 0; i <= 90; i++) {
      const x =
        i <= 44 ? -8 + ((mid + 7.52) * i) / 44 : i === 45 ? mid : mid + 0.48 + ((7.52 - mid) * (i - 46)) / 44;
      const y = elevation(x, z);
      const pt = [x, y, z];
      row.push(pt);
      if (i && j) {
        const level = y + random() * 0.14;
        const fill =
          i === 45 || i === 46
            ? "#057f9d"
            : level < 0.24
              ? "#d1c398"
              : level < 0.6
                ? "#83b671"
                : level < 1.3
                  ? "#508567"
                  : level < 1.9
                    ? "#567578"
                    : level < 2.38
                      ? "#81939b"
                      : "#eaf6ed";
        tri(prev[i - 1], row[i - 1], pt, fill, 0.94 + random() * 0.13);
        tri(pt, prev[i], prev[i - 1], fill, 0.94 + random() * 0.13);
      }
      if (i && (j === 0 || j === 64)) cliff(row[i - 1], pt);
      if (j && (i === 0 || i === 90)) cliff(prev[i], pt);
    }
    prev = row;
  }
  for (let i = 0; i < 100; i++) {
    const z = random() * 9.8 - 4.9,
      x = river(z) + (random() - 0.5) * 0.72;
    box(x, 0.014, z, random() * 0.15 + 0.04, 0.008, 0.026, choose(["#72e6ed", "#209fc5"]));
  }
  // Crop rows in small irregular patches.
  for (const [x, z, w, d] of [
    [-4.9, 3.7, 3.5, 2],
    [-1.8, 3.4, 2.4, 2.7],
    [4.7, 3.62, 3.7, 1.92],
    [-5.9, -0.94, 2.5, 1.5],
    [4.86, -1.1, 3.2, 1.75],
  ]) {
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 2; j++) {
        const left = x - w / 2 + (i * w) / 4,
          back = z - d / 2 + (j * d) / 2;
        const crop = choose(["#c4c850", "#e7b24e", "#77ac47", "#98bd4b", "#edcf71"]);
        for (let k = 0; k < 7; k++) {
          const cx = left + ((k + 0.5) * w) / 28,
            cz = back + d / 4;
          box(cx, 0.17, cz, w / 31, 0.17 + j * 0.04 + (k % 2) * 0.018, d * 0.46, crop);
        }
      }
  }
  const paths = roads.map((points) => new T.CatmullRomCurve3(points.map(([x, z]) => new T.Vector3(x, 0, z))));
  function roadPoint(path, t) {
    const v = path.getPointAt(t);
    v.y = max(0.32, elevation(v.x, v.z) + 0.055);
    return v;
  }
  paths.forEach((path, index) => {
    for (let i = 0; i < 110; i++) {
      const a = roadPoint(path, i / 110),
        b = roadPoint(path, (i + 1) / 110);
      if (index && a.x < 2.03 && a.x > 0.17) continue;
      const offset = new T.Vector3(a.z - b.z, 0, b.x - a.x).normalize().multiplyScalar(0.17);
      quad(
        ...[a.clone().add(offset), b.clone().add(offset), b.sub(offset), a.sub(offset)].map((p) => p.toArray()),
        "#ded2a9",
      );
    }
  });
  for (let i = 0; i < 850; i++) {
    const x = random() * 15.65 - 7.83,
      z = random() * 9.7 - 4.85,
      y = elevation(x, z);
    if (
      y > 1.8 ||
      y < 0.23 ||
      (abs(x) < 6.74 && z > -2.1 && abs(x - river(z)) > 1.18) ||
      (abs(x - river(z)) < 1.25 && abs(z) < 0.58)
    )
      continue;
    const size = 0.25 + random() * 0.58;
    box(x, y - 0.14, z, 0.063, size * 0.58, 0.063, "#654231");
    cone(x, y + size * 0.13, z, size * 0.31, size * 0.72, choose(["#1a5b50", "#19644e", "#124f4a"]));
    cone(x, y + size * 0.42, z, size * 0.25, size * 0.62, choose(["#288362", "#17674d", "#339967"]));
  }
  function house(x, z, roof) {
    const y = elevation(x, z),
      r = y + 0.39;
    box(x, y - 0.1, z, 0.46, 0.49, 0.4, "#fff4cd");
    box(x - 0.04, y, z + 0.204, 0.105, 0.24, 0.012, "#664333");
    box(x + 0.135, y + 0.16, z + 0.204, 0.1, 0.11, 0.012, "#264051");
    for (const side of [-1, 1]) {
      quad(
        [x - 0.28, r, z + side * 0.25],
        [x + 0.28, r, z + side * 0.25],
        [x + 0.28, r + 0.22, z],
        [x - 0.28, r + 0.22, z],
        roof,
      );
      tri(
        [x + side * 0.23, r, z - 0.25],
        [x + side * 0.23, r, z + 0.25],
        [x + side * 0.23, r + 0.22, z],
        "#fff2c9",
      );
    }
  }
  for (const i of [0, 2]) {
    const [x, z] = sites[i],
      s = i === 0 ? 1 : -1;
    for (const [dx, dz] of [
      [-1, -0.47],
      [-0.35, -0.72],
      [0.36, -0.57],
      [-1.24, 0.29],
      [-0.58, 0.42],
      [0, 0.84],
      [0.92, -0.88],
    ]) {
      house(x + dx * s, z + dz, choose(["#d24926", "#b53720", "#ff7643", "#e96336"]));
    }
  }
  // Striped market awnings and produce stands.
  for (const [x, z] of [
    [-2.25, -1.73],
    [-1.3, -1.85],
    [-0.4, -1.53],
    [-2.76, -1.05],
  ]) {
    for (const dx of [-0.31, 0.31]) box(x + dx, 0.24, z, 0.04, 0.58, 0.04, "#784332");
    box(x, 0.28, z, 0.72, 0.22, 0.37, "#a0592b");
    for (let k = 0; k < 7; k++) {
      box(x + (k - 3) * 0.117, 0.8, z, 0.118, 0.076, 0.63, k % 2 ? "#fff4d9" : "#ff9426");
      box(x + (k - 3) * 0.1, 0.5, z, 0.09, 0.09, 0.24, k % 2 ? "#83ad32" : "#ff5e21");
    }
  }
  batch();
  box(1.1, 0.22, 0, 1.98, 0.14, 0.58, "#bf8144");
  for (const z of [-0.28, 0.28]) {
    box(1.1, 0.52, z, 2, 0.048, 0.045, "#fc7331");
    for (let i = 0; i < 7; i++) box(0.14 + i * 0.32, -0.02, z, 0.055, 0.57, 0.055, "#8d4827");
  }
  const bridge = batch();
  const buses = paths.map(() => {
    box(0, 0.06, 0, 0.25, 0.16, 0.5, "#ff9614");
    box(0, 0.22, 0, 0.24, 0.12, 0.48, "#182938");
    box(0, 0.34, 0, 0.26, 0.045, 0.5, "#ffda43");
    for (const z of [-0.16, 0.16]) box(0, 0.015, z, 0.27, 0.1, 0.085, "#142335");
    const vehicle = batch();
    vehicle.castShadow = false;
    return vehicle;
  });
  let lastBridge;
  function render({ w, h, yaw, pitch, closed, progress }) {
    if (lastBridge !== closed) {
      renderer.shadowMap.needsUpdate = true;
      lastBridge = closed;
    }
    bridge.visible = !closed;
    const dpr = min(window.devicePixelRatio || 1, 1.7);
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr))
      renderer.setSize(w * dpr, h * dpr, false);
    const span = max(
      17.5 * cos(yaw) + 11 * abs(sin(yaw)),
      ((11 * sin(pitch) + 16 * abs(sin(yaw)) * sin(pitch) + 4 * cos(pitch) + 1.2) * w) / h,
    );
    const tall = (span * h) / w;
    Object.assign(camera, { left: -span / 2, right: span / 2, top: tall / 2, bottom: -tall / 2 });
    camera.position.set(25 * cos(pitch) * sin(yaw), 25 * sin(pitch) + 0.7, 25 * cos(pitch) * cos(yaw));
    camera.lookAt(0, 0.7, 0);
    camera.updateProjectionMatrix();
    buses.forEach((bus, i) => {
      bus.visible = !!progress;
      if (!progress) return;
      const u = progress[i];
      bus.position.copy(roadPoint(paths[i], u));
      const dir = paths[i].getTangentAt(u);
      bus.rotation.y = Math.atan2(dir.x, dir.z);
    });
    renderer.render(scene, camera);
    return (x, z, lift = 0) => {
      const v = new T.Vector3(x, elevation(x, z) + lift, z).project(camera);
      return [((1 + v.x) * w) / 2, ((1 - v.y) * h) / 2];
    };
  }
  return { render };
}

function valleyViewer() {
  let api, loading, valley;
  const poster = new Image();
  poster.onload = () => api?.redraw();
  function fallback() {
    poster.src = "/explainer/valley.webp";
  }
  const canvas = document.createElement("canvas");
  canvas.className = "cl-valley";
  canvas.setAttribute("aria-hidden", "true");
  canvas.addEventListener("webglcontextlost", () => {
    valley = null;
    fallback();
    api?.redraw();
  });
  function load() {
    if (loading) return;
    loading = true;
    import("/vendor/three.module.min.js")
      .then((T) => {
        if (
          canvas.getContext("webgl2", { alpha: true, antialias: true }) ||
          canvas.getContext("webgl", { alpha: true, antialias: true })
        ) {
          valley = createValley(T, canvas);
          api?.redraw();
        } else fallback();
      })
      .catch(() => {
        valley = null;
        fallback();
      });
  }
  return {
    canvas,
    poster,
    load,
    mount(controls) {
      api = controls;
      controls.wrap.prepend(canvas);
    },
    get scene() {
      return valley;
    },
  };
}
export const viewer = valleyViewer();
