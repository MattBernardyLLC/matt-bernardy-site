// The story at the top of the home page, driven by scroll.
// Stage 0: set growth goals. 1: map the workflow that hits them. 2: agents run the funnel. 3: growth over time.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

const YELLOW = new THREE.Color(0xffe45c);
const INK = new THREE.Color(0x1e2a32);
const GOAL_COUNT = 4;
const STEPS = ['Research', 'Create', 'Distribute', 'Engage', 'Convert', 'Measure'];
const TIERS = [
    { name: 'Reach', y: 1.18, agents: [1, 2], spread: 0.8, size: 0.72 },
    { name: 'Nurture', y: 0.15, agents: [1, 2], spread: 1.0, size: 0.64 },
    { name: 'Convert', y: -0.85, agents: [1, 2], spread: 1.3, size: 0.56 },
];
// Width of the funnel at height y
const funnelR = (y) => 0.3 + 2.25 * Math.pow(Math.min(1, Math.max(0, (y + 1.6) / 3.2)), 1.35);
const N = 20;
// Growth chart: bricks per week. Sums to N.
const WEEKS = [1, 1, 2, 2, 3, 3, 4, 4];
const BAR_X = (w) => (w - (WEEKS.length - 1) / 2) * 0.8;
const BRICK = 0.34, PITCH = 0.38, CHART_Y = -1.25, GOAL_BRICKS = 5;
// Workflow: steps on a gentle wave, ending at the goal
const STEP_X = (k) => -3.3 + k * 1.2;
const STEP_Y = (k) => 0.42 * Math.sin(k * 1.15 + 0.4);
const GOAL_END = new THREE.Vector3(3.95, 0.05, 0);

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const lerp = (a, b, t) => a + (b - a) * t;
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function noteTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(30,42,50,0.3)';
    g.lineWidth = 9;
    g.lineCap = 'round';
    [[52, 196], [92, 168], [132, 188]].forEach(([y, w]) => {
        g.beginPath();
        g.moveTo(40, y);
        g.bezierCurveTo(40 + w * 0.3, y - 6, 40 + w * 0.6, y + 6, 40 + w, y - 2);
        g.stroke();
    });
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

function numberTexture(n) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#1e2a32';
    g.font = '700 120px "Schibsted Grotesk", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(n), 128, 136);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

function softShadow() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    r.addColorStop(0, 'rgba(30,42,50,0.22)');
    r.addColorStop(1, 'rgba(30,42,50,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
}

// A small photo studio, baked into the environment map: a big softbox overhead,
// two tall strips at the sides, a low fill from the camera. Gives the glossy parts soft, clean highlights.
function studioEnvironment(renderer) {
    const s = new THREE.Scene();
    const wall = new THREE.MeshBasicMaterial({ color: 0xd2d6d9, side: THREE.BackSide });
    s.add(new THREE.Mesh(new THREE.BoxGeometry(24, 24, 24), wall));
    const panel = (w, h, pos, rot, k) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide }));
        m.position.set(...pos);
        m.rotation.set(...rot);
        s.add(m);
    };
    panel(12, 8, [0, 11, 1], [Math.PI / 2, 0, 0], 3.2);      // overhead softbox
    panel(3, 14, [-11, 2, 3], [0, Math.PI / 2, 0], 2.4);     // left strip
    panel(3, 14, [11, 2, -1], [0, -Math.PI / 2, 0], 1.5);    // right strip
    panel(16, 5, [0, 3, 11], [0, Math.PI, 0], 1.1);           // fill from the front
    panel(24, 24, [0, -11.5, 0], [-Math.PI / 2, 0, 0], 1.25); // white sweep below
    const pm = new THREE.PMREMGenerator(renderer);
    const tex = pm.fromScene(s, 0.035).texture;
    pm.dispose();
    return tex;
}

// The floor: a faint, softened mirror that fades out at its edges, so the page stays white
const FloorShader = {
    name: 'FloorShader',
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, strength: { value: 0.22 }, size: { value: new THREE.Vector2(1, 1) } },
    vertexShader: /* glsl */`
        uniform mat4 textureMatrix;
        uniform vec2 size;
        varying vec4 vUv;
        varying vec2 vLocal;
        void main() {
            vUv = textureMatrix * vec4(position, 1.0);
            vLocal = position.xy / size;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
    fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse;
        uniform float strength;
        varying vec4 vUv;
        varying vec2 vLocal;
        void main() {
            vec2 uv = vUv.xy / vUv.w;
            vec4 c = texture2D(tDiffuse, uv) * 0.2;
            for (int i = 0; i < 8; i++) {
                float a = float(i) * 0.785398;
                vec2 o = vec2(cos(a), sin(a));
                c += texture2D(tDiffuse, uv + o * 0.0035) * 0.06;
                c += texture2D(tDiffuse, uv + o * 0.008) * 0.04;
            }
            vec2 e = abs(vLocal) * 2.0;
            float fade = (1.0 - smoothstep(0.35, 1.0, e.x)) * (1.0 - smoothstep(0.1, 1.0, e.y));
            gl_FragColor = vec4(c.rgb, c.a * strength * fade);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
        }`,
};

// A tube that can be drawn progressively with setDrawRange
function drawableTube(curve, radius, color, segments = 120) {
    const geo = new THREE.TubeGeometry(curve, segments, radius, 10, false);
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.45, transparent: true });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.total = geo.index.count;
    mesh.userData.per = geo.index.count / segments;
    mesh.userData.segments = segments;
    mesh.userData.draw = (f) => {
        const segs = Math.round(clamp(f) * segments);
        geo.setDrawRange(0, Math.floor(segs * mesh.userData.per));
        mesh.visible = segs > 0;
    };
    return mesh;
}

function start() {
    const story = document.getElementById('story');
    const wrap = document.getElementById('story-3d');
    if (!story || !wrap) return;
    const canvas = wrap.querySelector('canvas');
    const labelLayer = wrap.querySelector('.story-labels');
    const steps = [...story.querySelectorAll('.story-step')];
    const marks = [...story.querySelectorAll('.story-progress li')];
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
        if (!renderer.getContext()) throw new Error('no context');
    } catch (e) {
        story.classList.add('static');
        return;
    }
    if (reduce) { story.classList.add('static'); return; }
    story.classList.add('live');

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

    // Soft studio light: most of it comes from the environment, one high key light casts soft shadows
    scene.environment = studioEnvironment(renderer);
    scene.environmentIntensity = 0.85;
    scene.add(new THREE.HemisphereLight(0xffffff, 0xe4e9ec, 0.55));
    const key = new THREE.DirectionalLight(0xfffaf2, 1.35);
    key.position.set(2.5, 9, 4.5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 7;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    Object.assign(key.shadow.camera, { left: -6.5, right: 6.5, top: 6.5, bottom: -6.5, near: 1, far: 24 });
    scene.add(key, key.target);

    // The floor: a soft shadow catcher and a faint reflection. It rises and falls to sit under each stage.
    const FLOOR_W = 15, FLOOR_D = 9;
    const floor = new THREE.Group();
    scene.add(floor);
    const mirror = new Reflector(new THREE.PlaneGeometry(FLOOR_W, FLOOR_D), {
        shader: FloorShader, textureWidth: 1024, textureHeight: 1024, clipBias: 0.002, multisample: 0,
    });
    mirror.material.transparent = true;
    mirror.material.depthWrite = false;
    mirror.material.uniforms.size.value.set(FLOOR_W, FLOOR_D);
    mirror.rotation.x = -Math.PI / 2;
    const catcher = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR_W, FLOOR_D), new THREE.ShadowMaterial({ color: 0x1e2a32, opacity: 0.12, depthWrite: false }));
    catcher.rotation.x = -Math.PI / 2;
    catcher.position.y = 0.002;
    catcher.receiveShadow = true;
    floor.add(mirror, catcher);

    const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
    const q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
    const fadeable = (mat, base = 1) => { mat.transparent = true; mat.userData.base = base; return mat; };
    const setFade = (list, f) => list.forEach((m) => { m.opacity = m.userData.base * f; });

    // Ground shadow that follows each formation
    const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: softShadow(), transparent: true, depthWrite: false, opacity: 0 })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.004;
    floor.add(shadow);

    // Stage 0: four growth goals, as targets
    const goals = new THREE.Group();
    scene.add(goals);
    const goalMats = [];
    const discGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.08, 96);
    const ringGeos = [0.42, 0.29, 0.16].map((r) => new THREE.TorusGeometry(r, 0.014, 10, 120));
    const dotGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.1, 48);
    const standGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.9, 12);
    const footGeo = new THREE.CylinderGeometry(0.2, 0.22, 0.04, 48);
    const goalTargets = [];
    for (let k = 0; k < GOAL_COUNT; k++) {
        const g = new THREE.Group();
        const face = fadeable(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.3, clearcoat: 0.6 }));
        const inkM = fadeable(new THREE.MeshStandardMaterial({ color: 0x1e2a32, roughness: 0.5 }));
        const dotM = fadeable(new THREE.MeshStandardMaterial({ color: 0xffe45c, emissive: 0xffe45c, emissiveIntensity: 0.25, roughness: 0.5 }));
        const disc = new THREE.Mesh(discGeo, face);
        disc.rotation.x = Math.PI / 2;
        g.add(disc);
        ringGeos.forEach((geo) => { const ring = new THREE.Mesh(geo, inkM); ring.position.z = 0.045; g.add(ring); });
        const dot = new THREE.Mesh(dotGeo, dotM);
        dot.rotation.x = Math.PI / 2;
        dot.position.z = 0.03;
        g.add(dot);
        const stand = new THREE.Mesh(standGeo, inkM);
        stand.position.y = -0.97;
        const foot = new THREE.Mesh(footGeo, inkM);
        foot.position.y = -1.42;
        g.add(stand, foot);
        g.position.set((k - (GOAL_COUNT - 1) / 2) * 1.55, 0.35, 0);
        g.userData = { home: g.position.clone() };
        goals.add(g);
        goalTargets.push(g);
        goalMats.push(face, inkM, dotM);
    }

    // Stage 1: the workflow. Numbered steps joined by a drawn path, ending at the goal.
    const flow = new THREE.Group();
    scene.add(flow);
    const flowMats = [];
    const stepNodes = STEPS.map((name, k) => {
        const g = new THREE.Group();
        const body = new THREE.Mesh(
            new RoundedBoxGeometry(0.74, 0.74, 0.2, 5, 0.09),
            [
                fadeable(new THREE.MeshPhysicalMaterial({ color: 0x1e2a32, roughness: 0.4, clearcoat: 0.8 })),
                fadeable(new THREE.MeshPhysicalMaterial({ color: 0x1e2a32, roughness: 0.4, clearcoat: 0.8 })),
                fadeable(new THREE.MeshPhysicalMaterial({ color: 0x1e2a32, roughness: 0.4, clearcoat: 0.8 })),
                fadeable(new THREE.MeshPhysicalMaterial({ color: 0x1e2a32, roughness: 0.4, clearcoat: 0.8 })),
                fadeable(new THREE.MeshPhysicalMaterial({ color: 0x1e2a32, roughness: 0.4, clearcoat: 0.8 })),
                fadeable(new THREE.MeshPhysicalMaterial({ color: 0x1e2a32, roughness: 0.4, clearcoat: 0.8 })),
            ]
        );
        body.material.forEach((m) => flowMats.push(m));
        const faceM = fadeable(new THREE.MeshStandardMaterial({ map: numberTexture(k + 1), roughness: 0.6 }));
        const face = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56), faceM);
        face.position.z = 0.102;
        flowMats.push(faceM);
        g.add(body, face);
        g.position.set(STEP_X(k), STEP_Y(k), 0);
        g.userData = { home: g.position.clone(), glow: 0 };
        flow.add(g);
        return g;
    });
    // the goal at the end of the workflow
    const endGoal = new THREE.Group();
    {
        const face = fadeable(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.3, clearcoat: 0.6 }));
        const inkM = fadeable(new THREE.MeshStandardMaterial({ color: 0x1e2a32, roughness: 0.5 }));
        const dotM = fadeable(new THREE.MeshStandardMaterial({ color: 0xffe45c, emissive: 0xffe45c, emissiveIntensity: 0.3, roughness: 0.5 }));
        const disc = new THREE.Mesh(discGeo, face);
        disc.rotation.x = Math.PI / 2;
        endGoal.add(disc);
        ringGeos.forEach((geo) => { const ring = new THREE.Mesh(geo, inkM); ring.position.z = 0.045; endGoal.add(ring); });
        const dot = new THREE.Mesh(dotGeo, dotM);
        dot.rotation.x = Math.PI / 2;
        dot.position.z = 0.03;
        endGoal.add(dot);
        endGoal.position.copy(GOAL_END);
        endGoal.scale.setScalar(0.82);
        flow.add(endGoal);
        flowMats.push(face, inkM, dotM);
    }
    const flowPoints = STEPS.map((_, k) => v3(STEP_X(k), STEP_Y(k), 0)).concat([GOAL_END.clone()]);
    const flowCurve = new THREE.CatmullRomCurve3(flowPoints, false, 'centripetal', 0.5);
    const flowLine = drawableTube(new THREE.CatmullRomCurve3(flowPoints.slice().reverse(), false, 'centripetal', 0.5), 0.016, 0x1e2a32, 240);
    flowLine.material.userData.base = 0.55;
    flowMats.push(flowLine.material);
    flow.add(flowLine);
    // the path the work travels, slightly in front of the steps
    const workCurve = new THREE.CatmullRomCurve3(flowPoints.map((p) => p.clone().add(v3(0, 0, 0.02))), false, 'centripetal', 0.5);

    // Stage 3: the results. Everything that converts stacks up by week, past the goal.
    const chart = new THREE.Group();
    scene.add(chart);
    const chartMats = [];
    const chartW = BAR_X(WEEKS.length - 1) - BAR_X(0) + 0.9;
    const BASE = CHART_Y - BRICK / 2;
    const COUNTS = [2, 3, 4, 5, 6, 8, 9, 12];
    const GOAL_N = 10, TH = 0.15, TP = 0.172;
    const goalY = BASE + GOAL_N * TP - 0.011;
    const hair = (y, op, z = 0.3) => {
        const m = fadeable(new THREE.MeshBasicMaterial({ color: 0x1e2a32, depthWrite: false }), op);
        chartMats.push(m);
        const line = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, chartW + 0.4, 8), m);
        line.rotation.z = Math.PI / 2;
        line.position.set(0.1, y, z);
        chart.add(line);
    };
    hair(BASE - 0.005, 0.28, 0);
    hair(goalY, 0.5);
    const tiles = [];
    COUNTS.forEach((n, w) => { for (let k = 0; k < n; k++) tiles.push({ w, k }); });
    const T = tiles.length;
    tiles.forEach((d, g) => {
        // every tile lands and settles before the final hold at stage 3
        d.start = 2.2 + 0.5 * (g / T);
        d.pos = v3(BAR_X(d.w), BASE + d.k * TP + TH / 2, 0);
        d.settled = d.k >= GOAL_N ? YELLOW.clone() : new THREE.Color(0x9aa4aa).lerp(INK, Math.pow(d.w / (COUNTS.length - 1), 0.8));
    });
    const stack = new THREE.InstancedMesh(
        new RoundedBoxGeometry(0.5, TH, 0.5, 3, 0.035),
        new THREE.MeshPhysicalMaterial({ roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.12 }),
        T
    );
    stack.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    stack.frustumCulled = false; // instances move far from where they start
    stack.castShadow = true;
    chart.add(stack);
    const SPOUT = v3(0, -2.35, 0);

    // Stage 2: the funnel, three tiers, two agents on each
    const funnel = new THREE.Group();
    scene.add(funnel);
    const profile = [new THREE.Vector2(0.22, -2.0), new THREE.Vector2(0.27, -1.6)];
    for (let y = -1.5; y <= 1.62; y += 0.08) profile.push(new THREE.Vector2(funnelR(y), y));
    const shellMat = new THREE.MeshPhysicalMaterial({
        color: 0xf4f7f9, roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05,
        envMapIntensity: 1.6, transparent: true, opacity: 0.17, side: THREE.DoubleSide, depthWrite: false,
    });
    const shell = new THREE.Mesh(new THREE.LatheGeometry(profile, 128), shellMat);
    funnel.add(shell);
    const ringMats = [];
    const ring = (r, y, tube, color, op) => {
        const m = new THREE.MeshStandardMaterial({ color, roughness: 0.5, transparent: true, opacity: op });
        const mesh = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 12, 160), m);
        mesh.rotation.x = Math.PI / 2;
        mesh.position.y = y;
        funnel.add(mesh);
        ringMats.push({ m, op });
    };
    ring(funnelR(1.62), 1.62, 0.022, 0x1e2a32, 1);
    TIERS.forEach((tier) => ring(funnelR(tier.y), tier.y, 0.01, 0x1e2a32, 0.55));

    // Robots: two on each tier. Shared geometry, scaled per tier.
    const G = {
        torso: new RoundedBoxGeometry(0.62, 0.5, 0.44, 5, 0.12),
        head: new RoundedBoxGeometry(0.7, 0.5, 0.52, 5, 0.17),
        visor: new RoundedBoxGeometry(0.56, 0.25, 0.05, 4, 0.08),
        eye: new THREE.SphereGeometry(0.048, 20, 12),
        stalk: new THREE.CylinderGeometry(0.016, 0.016, 0.16, 10),
        tip: new THREE.SphereGeometry(0.05, 20, 12),
        arm: new THREE.CapsuleGeometry(0.065, 0.2, 6, 12),
    };
    const modules = [];
    TIERS.forEach((tier, ti) => {
        tier.agents.forEach((_, side) => {
            const a = Math.PI / 2 + (side === 0 ? 1 : -1) * tier.spread;
            const r = funnelR(tier.y) + tier.size * 0.6;
            const g = new THREE.Group();
            g.position.set(Math.cos(a) * r, tier.y - tier.size * 0.3, Math.sin(a) * r);
            g.rotation.y = (-a + Math.PI / 2) * 0.55;
            g.scale.setScalar(tier.size);
            const shellM = new THREE.MeshPhysicalMaterial({ color: 0x1e2a32, roughness: 0.36, clearcoat: 0.9, clearcoatRoughness: 0.2, transparent: true });
            const visorM = new THREE.MeshPhysicalMaterial({ color: 0x0b1115, roughness: 0.1, clearcoat: 1, transparent: true });
            const glowM = new THREE.MeshStandardMaterial({ color: 0xffe45c, emissive: 0xffe45c, emissiveIntensity: 0.25, transparent: true });
            const torso = new THREE.Mesh(G.torso, shellM);
            const headG = new THREE.Group();
            headG.position.y = 0.53;
            const head = new THREE.Mesh(G.head, shellM);
            const visor = new THREE.Mesh(G.visor, visorM);
            visor.position.set(0, 0.01, 0.255);
            const eyeL = new THREE.Mesh(G.eye, glowM);
            const eyeR = new THREE.Mesh(G.eye, glowM);
            eyeL.position.set(-0.12, 0.01, 0.285);
            eyeR.position.set(0.12, 0.01, 0.285);
            const stalk = new THREE.Mesh(G.stalk, shellM);
            stalk.position.y = 0.32;
            const tip = new THREE.Mesh(G.tip, glowM);
            tip.position.y = 0.42;
            headG.add(head, visor, eyeL, eyeR, stalk, tip);
            const armL = new THREE.Mesh(G.arm, shellM);
            const armR = new THREE.Mesh(G.arm, shellM);
            armL.position.set(-0.4, -0.02, 0);
            armR.position.set(0.4, -0.02, 0);
            armL.rotation.z = -0.18;
            armR.rotation.z = 0.18;
            g.add(torso, headG, armL, armR);
            g.userData = {
                tier: ti, mats: [shellM, visorM, glowM], glowM, headG, armL, armR, glow: 0,
                home: g.position.clone(), size: tier.size,
                minD: funnelR(tier.y) * 0.3 + tier.size * 0.6,
            };
            funnel.add(g);
            modules.push(g);
        });
    });


    // The notes: one instanced mesh, every note moves through all four stages
    const notes = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshStandardMaterial({ map: noteTexture(), roughness: 0.7, emissive: 0x1c1c1c }),
        N
    );
    notes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    notes.frustumCulled = false; // instances move far from where they start
    scene.add(notes);

    const r = rng(7);
    // which brick of the chart each note becomes, earliest weeks first
    const slots = [];
    WEEKS.forEach((h, w) => { for (let k = 0; k < h; k++) slots.push({ w, k }); });
    const data = [];
    for (let i = 0; i < N; i++) {
        const s = slots[i];
        data.push({
            p0: v3((r() < 0.5 ? -1 : 1) * lerp(5.5, 8, r()), lerp(-2, 2.6, r()), lerp(-3, 1, r())),
            q0: q(lerp(-0.7, 0.7, r()), lerp(-0.9, 0.9, r()), lerp(-0.6, 0.6, r())),
            p3: v3(BAR_X(s.w), CHART_Y + s.k * PITCH, 0),
            u: i / N,
            phase: r() * Math.PI * 2,
        });
    }
    const S_NOTE = v3(0.7, 0.7, 0.025);
    const S_FLOW = v3(0.27, 0.27, 0.018);
    const S_CARD = v3(0.34, 0.21, 0.05);
    const S_FEED = v3(0.34, 0.34, 0.02);
    const S_BRICK = v3(0.58, BRICK, 0.58);

    // The funnel's contents: people. Many are reached, fewer stay, a few convert (yellow).
    const M = 100;
    const dots = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1, 1, 0.07),
        new THREE.MeshStandardMaterial({ map: noteTexture(), roughness: 0.7, emissive: 0x1c1c1c }),
        M
    );
    dots.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    dots.frustumCulled = false; // instances move far from where they start
    funnel.add(dots);
    const dr = rng(19);
    const dotData = [];
    for (let i = 0; i < M; i++) {
        const win = i % 9 === 0;
        dotData.push({
            u0: dr(), a0: dr() * Math.PI * 2, rf: lerp(0.15, 0.82, dr()), win,
            // where a non-converter drops out: more leave early than late
            drop: win ? -9 : lerp(1.45, -1.45, Math.pow(dr(), 1.4)),
            out: dr(), size: lerp(0.8, 1.15, dr()),
        });
    }
    const dotPos = Array.from({ length: M }, () => new THREE.Vector3());
    const GREY = new THREE.Color(0xb7c0c5);
    const DC = new THREE.Color();
    const DS = new THREE.Vector3();
    const Q0 = new THREE.Quaternion();
    function updateDots(t, fo) {
        for (let i = 0; i < M; i++) {
            const d = dotData[i];
            const u = (d.u0 + t * 0.055) % 1;
            const y = lerp(2.25, -2.75, u);
            let rad;
            if (y > 1.62) rad = funnelR(1.62) * d.rf * 0.9;
            else if (y > -1.55) rad = funnelR(y) * d.rf;
            else rad = 0.16 * d.rf;
            let s = 0.17 * d.size;
            let leave = 0;
            if (!d.win && y < d.drop) leave = clamp((d.drop - y) / 0.4);
            rad += leave * (0.5 + d.out * 0.7);
            const ang = d.a0 + u * 7;
            dotPos[i].set(Math.cos(ang) * rad, y + leave * 0.12, Math.sin(ang) * rad);
            // the ones that drop out grey off and drift away; the ones that convert stay yellow
            DC.copy(YELLOW).lerp(GREY, ease(leave) * 0.9);
            if (d.win) s *= 1 + 0.25 * ease(clamp((-0.6 - y) / 1.2));
            s *= (1 - leave) * ease(clamp(u / 0.05)) * ease(clamp((1 - u) / 0.05)) * fo;
            DS.set(Math.max(0.0001, s), Math.max(0.0001, s), Math.max(0.0001, s));
            QT.setFromEuler(ET.set(0.5 * Math.sin(t + d.a0), -ang, 0.35 * Math.sin(t * 0.8 + d.u0 * 9)));
            m4.compose(dotPos[i], QT, DS);
            dots.setMatrixAt(i, m4);
            dots.setColorAt(i, DC);
        }
        dots.instanceMatrix.needsUpdate = true;
        dots.instanceColor.needsUpdate = true;
    }

    // Camera framing per stage: center, half width, half height, height of the eye above center
    const KF = [
        { p: 0, c: GOAL_END.clone(), hw: 0.7, hh: 0.7, lift: 0.1 },
        { p: 1, c: v3(0.3, 0.05, 0), hw: 4.55, hh: 1.35, lift: 0.8 },
        { p: 2, c: v3(0, -0.05, 0), hw: 3.4, hwNarrow: 2.8, hh: 2.45, lift: 2.4 },
        { p: 2.4, c: v3(BAR_X(1.5), BASE + 0.45, 0), hw: 1.9, hh: 1.0, lift: 0.4 },
        { p: 3, c: v3(0.1, BASE + 1.25, 0), hw: 3.7, hh: 1.75, lift: 1.1 },
    ];
    const cams = [
        { c: v3(0, 0.0, 0), hw: 3.05, hh: 1.65, lift: 0.5 },
        { c: v3(0.3, 0.05, 0), hw: 4.55, hh: 1.35, lift: 0.8 },
        { c: v3(0, -0.05, 0), hw: 3.4, hwNarrow: 2.8, hh: 2.45, lift: 2.4 },
        { c: v3(0, -0.05, 0), hw: 3.9, hh: 1.75, lift: 1.5 },
    ];
    function camDist(cam) {
        const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        const hw = camera.aspect < 0.9 && cam.hwNarrow ? cam.hwNarrow : cam.hw;
        return Math.max(cam.hh / tv, hw / (tv * camera.aspect)) * 1.12 + 1.2;
    }

    // HTML labels
    const mk = (text, cls) => { const el = document.createElement('span'); el.className = 'story-label ' + cls; el.textContent = text; labelLayer.appendChild(el); return el; };
        const stepLabels = STEPS.map((s) => mk(s, 'step'));
    const endLabel = mk('Goal', 'step end');
    const weekLabels = WEEKS.map((_, w) => mk('W' + (w + 1), 'week'));
    const goalLineLabel = mk('Goal', 'step end');
    const chartTitle = mk('Growth over time', 'chart-title');

    const m4 = new THREE.Matrix4();
    const P = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3();
    const Q = new THREE.Quaternion(), QA = new THREE.Quaternion(), QB = new THREE.Quaternion();
    const S = new THREE.Vector3(), SA = new THREE.Vector3(), SB = new THREE.Vector3();
    const C = new THREE.Color(), CA = new THREE.Color(), CB = new THREE.Color();
    const tmp = new THREE.Vector3();
    const QT = new THREE.Quaternion(), ET = new THREE.Euler();
    const feed = Array.from({ length: N }, () => new THREE.Vector3());
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    let width = 1, height = 1, sway = 0;

    // Where each note is at a stage, written into out vectors
    function stageState(i, stage, t, pos, quat, scl, col) {
        const d = data[i];
        if (stage === 0) {
            pos.copy(d.p0);
            quat.copy(d.q0);
            scl.copy(S_NOTE).multiplyScalar(0.001);
            col.copy(YELLOW);
        } else if (stage === 1) {
            const u = (d.u + t * 0.03) % 1;
            workCurve.getPointAt(u, pos);
            pos.y += 0.05 * Math.sin(t * 2 + d.phase);
            quat.setFromEuler(ET.set(0.15 * Math.sin(t * 1.3 + d.phase), 0.3 * Math.sin(t + d.phase), 0.12 * Math.sin(t * 0.9 + d.phase)));
            const edge = Math.min(u / 0.05, (1 - u) / 0.06, 1);
            // work disappears into each step and comes out the other side
            let near = 9;
            for (let k = 0; k < STEPS.length; k++) near = Math.min(near, Math.abs(pos.x - STEP_X(k)));
            near = Math.min(near, Math.abs(pos.x - GOAL_END.x) + 0.1);
            scl.copy(S_FLOW).multiplyScalar(ease(clamp(edge)) * ease(clamp((near - 0.3) / 0.22)));
            col.copy(YELLOW);
        } else if (stage === 2) {
            // the work is fed into the top of the funnel and becomes reach
            const u = (d.u + t * 0.12) % 1;
            const y = lerp(2.7, 1.55, u);
            const ang = d.phase + sway;
            pos.set(Math.cos(ang) * 0.9 * (0.4 + d.u), y, Math.sin(ang) * 0.9 * (0.4 + d.u));
            quat.setFromEuler(ET.set(0.3 * Math.sin(t + d.phase), d.phase, 0.2));
            scl.copy(S_FLOW).multiplyScalar(0.72 * ease(clamp((y - 1.62) / 0.3)) * ease(clamp(u / 0.12)));
            col.copy(YELLOW);
        } else if (stage === 99) {
            const u = (d.u + t * 0.05) % 1;
            const y = lerp(2.4, -2.7, u);
            const rad = y > 1.6 ? funnelR(1.6) * 0.72 : y < -1.6 ? 0.0 : funnelR(y) * 0.7;
            const ang = d.phase + u * Math.PI * 5 + sway;
            pos.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
            const f = ease(clamp((1.3 - y) / 2.9));
            quat.setFromEuler(ET.set(0.35 * Math.sin(ang * 2), -ang, 0.25));
            scl.copy(S_FEED).lerp(S_CARD, f);
            const edge = Math.min(u / 0.07, (1 - u) / 0.07, 1);
            scl.multiplyScalar(ease(clamp(edge)));
            col.copy(YELLOW).lerp(INK, f);
        } else {
            pos.set(0, 1.6, 0);
            quat.identity();
            scl.set(0.001, 0.001, 0.001);
            col.copy(YELLOW);
        }
    }

    function resize() {
        const rect = wrap.getBoundingClientRect();
        width = Math.max(1, rect.width);
        height = Math.max(1, rect.height);
        renderer.setSize(width, height, false);
        const dpr = renderer.getPixelRatio();
        mirror.getRenderTarget().setSize(Math.round(width * dpr * 0.6), Math.round(height * dpr * 0.6));
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
    }

    // Scroll gives a stage position from 0 to 3, holding still at each stage
    function scrollStage() {
        const rect = story.getBoundingClientRect();
        const run = rect.height - window.innerHeight;
        const raw = clamp(-rect.top / Math.max(1, run)) * 3.6;
        const k = Math.min(3, Math.floor(raw));
        const f = raw - k;
        return k >= 3 ? 3 : k + ease(clamp((f - 0.25) / 0.55));
    }
    // Autoplay: each stage holds, then moves to the next. After the last, fade out and start over.
    const HOLD = [3.4, 3.4, 3.8, 4.8], MOVE = [2.6, 2.6, 2.8], FADE = 0.7;
    const starts = [0];
    for (let k = 0; k < 3; k++) starts.push(starts[k] + HOLD[k] + MOVE[k]);
    const CYCLE = starts[3] + HOLD[3] + FADE * 2;
    let playT = 0, lastMs = null;
    function autoStage(T) {
        const c = T % CYCLE;
        for (let k = 0; k < 3; k++) {
            const m0 = starts[k] + HOLD[k];
            if (c < m0) return { p: k, fade: k === 0 ? clamp(c / FADE) : 1 };
            // moves ease in and out, so each stage starts gently and lands softly
            if (c < starts[k + 1]) return { p: k + ease((c - m0) / MOVE[k]), fade: 1 };
        }
        const end = starts[3] + HOLD[3];
        return { p: 3, fade: c < end ? 1 : clamp(1 - (c - end) / FADE) };
    }
    let target = 0, stageNow = 0, stageVel = 0;
    if (typeof window.__storyStage === 'number') stageNow = target = window.__storyStage;

    const project = (v) => { tmp.copy(v).project(camera); return [(tmp.x * 0.5 + 0.5) * width, (-tmp.y * 0.5 + 0.5) * height]; };
    const place = (el, v, anchor, op) => {
        const [x, y] = project(v);
        el.style.transform = `translate(${x}px, ${y}px) ${anchor}`;
        el.style.opacity = op;
    };

    function frame(ms) {
        const t = ms / 1000;
        const dt = lastMs == null ? 0 : Math.min(0.1, (ms - lastMs) / 1000);
        lastMs = ms;
        if (typeof window.__storyStage === 'number') {
            // a stage set from outside: a critically damped spring, no overshoot
            target = window.__storyStage;
            const W = 6.5, h = Math.min(dt, 0.05);
            stageVel += (W * W * (target - stageNow) - 2 * W * stageVel) * h;
            stageNow += stageVel * h;
            if (Math.abs(target - stageNow) < 0.0005 && Math.abs(stageVel) < 0.002) { stageNow = target; stageVel = 0; }
        } else {
            playT += dt;
            const a = autoStage(playT);
            stageNow = a.p;
            wrap.style.opacity = a.fade;
        }
        const p = stageNow;
        const a = Math.min(2, Math.floor(p));
        const e = p - a;
        const narrow = width < 600;

        const ce = ease(e);
        pointer.x += (pointer.tx - pointer.x) * 0.04;
        pointer.y += (pointer.ty - pointer.y) * 0.04;
        let kf = 0;
        while (kf < KF.length - 2 && p > KF[kf + 1].p) kf++;
        const ka = KF[kf], kb = KF[kf + 1];
        const ke = ease(clamp((p - ka.p) / (kb.p - ka.p)));
        const dist = lerp(camDist(ka), camDist(kb), ke);
        const lift = lerp(ka.lift, kb.lift, ke);
        A.copy(ka.c).lerp(kb.c, ke);
        camera.position.set(A.x + pointer.x * 0.3, A.y + lift - pointer.y * 0.2, dist);
        camera.lookAt(A);

        // notes
        for (let i = 0; i < N; i++) {
            const lag = (i / (N - 1)) * 0.35;
            const ei = ease(clamp((e - lag) / 0.65));
            stageState(i, a, t, A, QA, SA, CA);
            stageState(i, a + 1, t, B, QB, SB, CB);
            P.copy(A).lerp(B, ei);
            P.z += Math.sin(Math.PI * ei) * 0.9;
            Q.copy(QA).slerp(QB, ei);
            S.copy(SA).lerp(SB, ei);
            C.copy(CA).lerp(CB, Math.min(1, ei * 1.7));
            m4.compose(P, Q, S);
            notes.setMatrixAt(i, m4);
            notes.setColorAt(i, C);
        }
        notes.instanceMatrix.needsUpdate = true;
        notes.instanceColor.needsUpdate = true;

        goals.visible = false;

        // workflow: builds step by step, then work moves through it
        const build = p <= 1 ? clamp(p) : 1;
        const flowOn = p <= 1 ? 1 : clamp(1 - (p - 1) * 2.6);
        flow.visible = flowOn > 0.01;
        setFade(flowMats, flowOn);
        const steps7 = build * 7.2;
        stepNodes.forEach((g, k) => {
            const on = ease(clamp(steps7 - (STEPS.length - 1 - k) - 0.7));
            const u = g.userData;
            // a step lights up as work passes
            let glow = 0;
            if (a === 1 || (a === 0 && e > 0.6)) {
                for (let i = 0; i < N; i++) {
                    workCurve.getPointAt((data[i].u + t * 0.03) % 1, tmp);
                    glow = Math.max(glow, 1 - Math.abs(tmp.x - u.home.x) / 0.35);
                }
            }
            u.glow = Math.max(clamp(glow), u.glow * 0.9);
            g.position.copy(u.home);
            g.position.y += (1 - on) * -0.5 + Math.sin(t * 0.8 + k) * 0.03 + u.glow * 0.05;
            g.scale.setScalar(0.001 + on * (1 + u.glow * 0.05));
            place(stepLabels[k], tmp.set(u.home.x, u.home.y - 0.6, 0), 'translate(-50%, 0)', narrow ? 0 : clamp(on * flowOn * 2 - 1));
        });
        const endOn = 1;
        endGoal.scale.setScalar(0.82);
        endGoal.rotation.y = Math.sin(t * 0.6) * 0.2;
        place(endLabel, tmp.set(GOAL_END.x, GOAL_END.y + 0.58, 0), 'translate(-50%, -100%)', clamp(endOn * flowOn * 2 - 1));
        flowLine.userData.draw(clamp((steps7 - 0.6) / 6));

        // the funnel in stage 2
        const agentsOn = p <= 2 ? clamp(1 - (2 - p) * 1.5) : clamp(1 - (p - 2) * 4);
        funnel.visible = agentsOn > 0.01;
        sway = Math.sin(t * 0.22) * 0.32;
        funnel.rotation.y = sway;
        const fo = ease(agentsOn);
        funnel.position.y = (1 - fo) * -0.6;
        shellMat.opacity = 0.2 * fo;
        ringMats.forEach((r) => { r.m.opacity = r.op * fo; });
        funnel.updateMatrixWorld();
        const live = a === 2 || (a === 1 && e > 0.4) || (a === 2 && e < 0.6);
        if (funnel.visible) updateDots(t, fo);
        modules.forEach((g, k) => {
            const u = g.userData;
            const on = ease(clamp(agentsOn * 1.7 - u.tier * 0.18));
            g.scale.setScalar(u.size * (0.001 + on));
            u.mats.forEach((m) => { m.opacity = on; });
            let glow = 0;
            if (live) {
                tmp.copy(u.home);
                tmp.y += u.size * 0.3;
                for (let i = 0; i < M; i++) if (dotData[i].win) glow = Math.max(glow, 1 - (dotPos[i].distanceTo(tmp) - u.minD) / 0.5);
            }
            u.glow = Math.max(clamp(glow), u.glow * 0.94);
            u.glowM.emissiveIntensity = 0.25 + u.glow * 1.6;
            // idle life, and a small lift while working
            g.position.copy(u.home);
            g.position.y += Math.sin(t * 1.1 + k * 1.7) * 0.02 + u.glow * 0.05 * u.size;
            u.headG.rotation.y = Math.sin(t * 0.7 + k) * 0.25;
            u.headG.rotation.x = -0.12 * u.glow;
            u.armL.rotation.z = -0.18 - u.glow * 0.5;
            u.armR.rotation.z = 0.18 + u.glow * 0.5;
        });

        // results: converted tiles leave the spout and stack up, week by week, past the goal
        const chartOn = clamp((p - 2.12) * 2.2);
        chart.visible = chartOn > 0.01;
        setFade(chartMats, chartOn);
        for (let g = 0; g < T; g++) {
            const d = tiles[g];
            const f = ease(clamp((p - d.start) / 0.11));
            const settle = clamp((p - d.start - 0.1) / 0.035);
            P.copy(SPOUT).lerp(d.pos, f);
            P.z += Math.sin(Math.PI * f) * 0.25;
            P.y += Math.sin(Math.PI * f) * 0.35;
            QT.setFromEuler(ET.set((1 - f) * 1.2, (1 - f) * 2.5, 0));
            const sc = f > 0.001 ? lerp(0.45, 1, f) : 0.0001;
            S.set(sc, sc, sc);
            m4.compose(P, QT, S);
            stack.setMatrixAt(g, m4);
            C.copy(YELLOW).lerp(d.settled, settle);
            stack.setColorAt(g, C);
        }
        stack.instanceMatrix.needsUpdate = true;
        stack.instanceColor.needsUpdate = true;
        weekLabels.forEach((el, w) => place(el, tmp.set(BAR_X(w), BASE - 0.14, 0.3), 'translate(-50%, 0)', narrow && w % 2 ? 0 : chartOn));
        place(goalLineLabel, tmp.set(-chartW / 2 - 0.1, goalY, 0.3), 'translate(-100%, -50%)', chartOn);
        place(chartTitle, tmp, '', 0);

        // the floor glides to sit under each stage
        const FY = [-1.05, -1.3, -2.32, BASE - 0.003];
        // before the results, it rises fast, while the funnel fades and before the first tile lands
        const fk = Math.min(2, Math.floor(p));
        const fe = fk === 2 ? ease(clamp((p - 2.0) / 0.2)) : ease(clamp((p - fk - 0.15) / 0.7));
        floor.position.y = lerp(FY[fk], FY[fk + 1], fe);
        // the reflection dims while the floor moves, so nothing reflects from the wrong height
        mirror.material.uniforms.strength.value = 0.22 * (1 - Math.sin(Math.PI * fe));
        floor.position.x = p < 1 ? GOAL_END.x * (1 - ease(p)) : 0;
        const formed = Math.max(agentsOn, chartOn);
        shadow.material.opacity = formed * 0.55;
        if (p < 2.5) { shadow.position.x = 0; shadow.scale.set(4.2, 2.2, 1); }
        else { shadow.position.x = 0; shadow.scale.set(8, 1.4, 1); }

        // copy
        const active = Math.round(p);
        steps.forEach((s, k) => s.classList.toggle('is-active', k === active));
        marks.forEach((m, k) => m.classList.toggle('is-active', k === active));

        renderer.render(scene, camera);
    }

    resize();
    new ResizeObserver(resize).observe(wrap);
    window.addEventListener('pointermove', (ev) => {
        pointer.tx = (ev.clientX / window.innerWidth) * 2 - 1;
        pointer.ty = (ev.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });

    // Progress marks jump to a stage
    marks.forEach((m, k) => m.querySelector('a')?.addEventListener('click', (ev) => {
        ev.preventDefault();
        playT = Math.floor(playT / CYCLE) * CYCLE + starts[k] + (k === 0 ? FADE : 0);
    }));

    let visible = true;
    new IntersectionObserver((en) => { visible = en[0].isIntersecting; }).observe(story);
    function loop(now) {
        if (visible && !document.hidden) frame(now); else lastMs = null;
        requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
    requestAnimationFrame(() => wrap.classList.add('ready'));
}

// Fonts first, so the step numbers draw in the site's typeface
(document.fonts ? document.fonts.ready : Promise.resolve()).then(start);
