// The story at the top of the home page, driven by scroll.
// Stage 0: ideas are out there. 1: they get organized. 2: agents transform them. 3: the result is impact.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const YELLOW = new THREE.Color(0xffe45c);
const INK = new THREE.Color(0x1e2a32);
const LANES = ['Events', 'Conversations', 'Lessons', 'Builds'];
const AGENTS = ['Chief of Staff', 'Content', 'Network', 'Revenue', 'Reviewer', 'Engineer'];
const N = 20;
const BARS = [2, 3, 4, 5, 6];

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
    g.strokeStyle = 'rgba(30,42,50,0.34)';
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

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);

    scene.add(new THREE.HemisphereLight(0xffffff, 0xd3dade, 1.35));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(3, 6, 8);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.45);
    fill.position.set(-6, 2, 4);
    scene.add(fill);

    // Ground shadow that follows each formation
    const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: softShadow(), transparent: true, depthWrite: false, opacity: 0 })
    );
    shadow.rotation.x = -Math.PI / 2;
    scene.add(shadow);

    // Stage 1: the board
    const board = new THREE.Group();
    const boardBody = new THREE.Mesh(
        new RoundedBoxGeometry(4.3, 5.05, 0.08, 4, 0.04),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, transparent: true })
    );
    board.add(boardBody);
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xd8dde0, transparent: true });
    for (let k = 1; k < 4; k++) {
        const l = new THREE.Mesh(new THREE.PlaneGeometry(0.012, 4.55), lineMat);
        l.position.set(-2.15 + k * 1.075, -0.18, 0.045);
        board.add(l);
    }
    const head = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 0.014), new THREE.MeshBasicMaterial({ color: 0x1e2a32, transparent: true }));
    head.position.set(0, 2.06, 0.045);
    board.add(head);
    board.position.set(0, 0.25, -0.1);
    scene.add(board);
    const boardMats = [boardBody.material, lineMat, head.material];

    // Stage 2: the agents and the line they sit on
    const agents = new THREE.Group();
    scene.add(agents);
    const track = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.01, 8.2, 8),
        new THREE.MeshBasicMaterial({ color: 0x1e2a32, transparent: true, opacity: 0.25 })
    );
    track.rotation.z = Math.PI / 2;
    agents.add(track);
    const agentGeo = new RoundedBoxGeometry(0.66, 0.66, 0.66, 5, 0.12);
    const stripGeo = new RoundedBoxGeometry(0.38, 0.05, 0.02, 2, 0.01);
    const modules = AGENTS.map((name, k) => {
        const g = new THREE.Group();
        const body = new THREE.Mesh(agentGeo, new THREE.MeshPhysicalMaterial({ color: 0x1e2a32, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.35, transparent: true }));
        const stripMat = new THREE.MeshStandardMaterial({ color: 0xffe45c, emissive: 0xffe45c, emissiveIntensity: 0.1, transparent: true });
        const strip = new THREE.Mesh(stripGeo, stripMat);
        strip.position.set(0, -0.17, 0.335);
        g.add(body, strip);
        g.userData = { x: (k - 2.5) * 1.12, body, stripMat, glow: 0 };
        agents.add(g);
        return g;
    });

    // The notes: one instanced mesh, every note moves through all four stages
    const notes = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshStandardMaterial({ map: noteTexture(), roughness: 0.85, emissive: 0x383838 }),
        N
    );
    notes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(notes);

    const r = rng(7);
    const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
    const q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));

    // Bars: which brick each note becomes
    const slots = [];
    BARS.forEach((h, b) => { for (let k = 0; k < h; k++) slots.push({ b, k, h }); });

    const data = [];
    for (let i = 0; i < N; i++) {
        const col = i % 4, row = Math.floor(i / 4);
        const s = slots[i];
        data.push({
            // 0: out there
            p0: v3(lerp(-3.9, 3.9, r()), lerp(-2.3, 2.7, r()), lerp(-2.6, 1.4, r())),
            q0: q(lerp(-0.7, 0.7, r()), lerp(-0.9, 0.9, r()), lerp(-0.6, 0.6, r())),
            // 1: organized
            p1: v3((col - 1.5) * 1.075, 1.5 - row * 0.86, 0.06),
            q1: q(0, 0, lerp(-0.05, 0.05, r())),
            // 3: impact
            p3: v3((s.b - 2) * 0.9, -1.25 + s.k * 0.4, 0),
            q3: q(0, 0, 0),
            top: s.k === s.h - 1 && s.b === BARS.length - 1,
            u: i / N,
            phase: r() * Math.PI * 2,
        });
    }
    const S_NOTE = v3(0.7, 0.7, 0.025);
    const S_CARD = v3(0.34, 0.21, 0.05);
    const S_FEED = v3(0.34, 0.34, 0.02);
    const S_BRICK = v3(0.74, 0.35, 0.74);

    // Camera framing per stage: center, half width, half height, height of the eye above center
    const cams = [
        { c: v3(0, 0.2, 0), hw: 4.3, hh: 2.9, lift: 0.3 },
        { c: v3(0, 0.3, 0), hw: 2.3, hh: 2.85, lift: 0.2 },
        { c: v3(0, 0.0, 0), hw: 3.7, hh: 1.3, lift: 1.3 },
        { c: v3(0, -0.1, 0), hw: 2.7, hh: 1.75, lift: 1.1 },
    ];
    function camDist(k) {
        const cam = cams[k];
        const half = THREE.MathUtils.degToRad(camera.fov / 2);
        const tv = Math.tan(half);
        return Math.max(cam.hh / tv, cam.hw / (tv * camera.aspect)) * 1.12 + 1.2;
    }

    // HTML labels
    const mk = (text, cls) => { const el = document.createElement('span'); el.className = 'story-label ' + cls; el.textContent = text; labelLayer.appendChild(el); return el; };
    const laneLabels = LANES.map((t) => mk(t, 'lane'));
    const agentLabels = AGENTS.map((t) => mk(t, 'agent'));

    const m4 = new THREE.Matrix4();
    const P = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3();
    const Q = new THREE.Quaternion(), QA = new THREE.Quaternion(), QB = new THREE.Quaternion();
    const S = new THREE.Vector3(), SA = new THREE.Vector3(), SB = new THREE.Vector3();
    const C = new THREE.Color(), CA = new THREE.Color(), CB = new THREE.Color();
    const tmp = new THREE.Vector3();
    const QT = new THREE.Quaternion(), ET = new THREE.Euler();
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    let width = 1, height = 1;

    // Where each note is at a stage, written into out vectors
    function stageState(i, stage, t, pos, quat, scl, col) {
        const d = data[i];
        if (stage === 0) {
            pos.copy(d.p0);
            pos.x += Math.sin(t * 0.35 + d.phase) * 0.18;
            pos.y += Math.cos(t * 0.3 + d.phase * 1.3) * 0.16;
            quat.copy(d.q0).multiply(QT.setFromEuler(ET.set(Math.sin(t * 0.4 + d.phase) * 0.12, Math.cos(t * 0.33 + d.phase) * 0.15, 0)));
            scl.copy(S_NOTE);
            col.copy(YELLOW);
        } else if (stage === 1) {
            pos.copy(d.p1);
            quat.copy(d.q1);
            scl.copy(S_NOTE).multiplyScalar(0.92);
            col.copy(YELLOW);
        } else if (stage === 2) {
            const u = (d.u + t * 0.045) % 1;
            const x = lerp(-4.1, 4.1, u);
            pos.set(x, 0.0, 0);
            // transformation happens across the agents
            const f = ease(clamp((x + 3.1) / 6.2));
            quat.identity();
            scl.copy(S_FEED).lerp(S_CARD, f);
            col.copy(YELLOW).lerp(INK, f);
            // hide while inside an agent, so notes read as passing through
            const inside = modules.reduce((m, g) => Math.max(m, 1 - Math.abs(x - g.userData.x) / 0.36), 0);
            scl.multiplyScalar(1 - clamp(inside) * 0.9);
        } else {
            pos.copy(d.p3);
            quat.copy(d.q3);
            scl.copy(S_BRICK);
            col.copy(d.top ? YELLOW : INK);
        }
    }

    function resize() {
        const rect = wrap.getBoundingClientRect();
        width = Math.max(1, rect.width);
        height = Math.max(1, rect.height);
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.fov = 30;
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
    let target = 0, stageNow = 0;
    if (typeof window.__storyStage === 'number') stageNow = target = window.__storyStage;

    function frame(ms) {
        const t = ms / 1000;
        target = typeof window.__storyStage === 'number' ? window.__storyStage : scrollStage();
        stageNow += (target - stageNow) * 0.085;
        if (Math.abs(target - stageNow) < 0.0005) stageNow = target;
        const p = stageNow;
        const a = Math.min(2, Math.floor(p));
        const e = p - a;

        const ce = ease(e);
        pointer.x += (pointer.tx - pointer.x) * 0.04;
        pointer.y += (pointer.ty - pointer.y) * 0.04;
        const ca = cams[a], cb = cams[Math.min(3, a + 1)];
        const dist = lerp(camDist(a), camDist(Math.min(3, a + 1)), ce);
        const lift = lerp(ca.lift, cb.lift, ce);
        A.copy(ca.c).lerp(cb.c, ce);
        camera.position.set(A.x + pointer.x * 0.3, A.y + lift - pointer.y * 0.2, dist);
        camera.lookAt(A);

        // notes
        for (let i = 0; i < N; i++) {
            const lag = (i / (N - 1)) * 0.35;
            const ei = ease(clamp((e - lag) / 0.65));
            stageState(i, a, t, A, QA, SA, CA);
            stageState(i, a + 1, t, B, QB, SB, CB);
            P.copy(A).lerp(B, ei);
            P.z += Math.sin(Math.PI * ei) * 1.1;
            Q.copy(QA).slerp(QB, ei);
            S.copy(SA).lerp(SB, ei);
            C.copy(CA).lerp(CB, ei);
            m4.compose(P, Q, S);
            notes.setMatrixAt(i, m4);
            notes.setColorAt(i, C);
        }
        notes.instanceMatrix.needsUpdate = true;
        notes.instanceColor.needsUpdate = true;

        // board in stage 1
        const boardOn = clamp(1 - Math.abs(p - 1) * 1.6);
        board.visible = boardOn > 0.01;
        board.scale.setScalar(0.92 + 0.08 * ease(boardOn));
        board.position.z = -0.1 - (1 - boardOn) * 1.5;
        boardMats.forEach((m) => { m.opacity = boardOn; });

        // agents in stage 2
        const agentsOn = clamp(1 - Math.abs(p - 2) * 1.5);
        agents.visible = agentsOn > 0.01;
        track.material.opacity = 0.25 * agentsOn;
        modules.forEach((g, k) => {
            const on = ease(clamp(agentsOn * 1.6 - k * 0.1));
            g.position.set(g.userData.x, (1 - on) * -1.2, 0);
            g.scale.setScalar(0.001 + on);
            g.userData.body.material.opacity = on;
            g.userData.stripMat.opacity = on;
            // light up when a note passes through
            let glow = 0;
            if (a === 2 || (a === 1 && e > 0.5)) {
                for (let i = 0; i < N; i++) {
                    const x = lerp(-4.1, 4.1, (data[i].u + t * 0.045) % 1);
                    glow = Math.max(glow, 1 - Math.abs(x - g.userData.x) / 0.3);
                }
            }
            g.userData.glow = Math.max(clamp(glow), g.userData.glow * 0.93);
            g.userData.stripMat.emissiveIntensity = 0.1 + g.userData.glow * 1.4;
            g.rotation.y = Math.sin(t * 0.6 + k) * 0.05;
        });

        // shadow under whatever is formed
        const formed = Math.max(boardOn, agentsOn, clamp(p - 2));
        shadow.material.opacity = formed * 0.9;
        shadow.position.set(0, p > 2.5 ? -1.5 : -2.25, 0);
        shadow.scale.set(p > 1.5 ? 8 : 5.5, p > 1.5 ? 2.6 : 2.2, 1);

        // labels
        const project = (v) => { tmp.copy(v).project(camera); return [(tmp.x * 0.5 + 0.5) * width, (-tmp.y * 0.5 + 0.5) * height]; };
        laneLabels.forEach((el, k) => {
            const [x, y] = project(tmp.set((k - 1.5) * 1.075, 2.3, 0.06).applyMatrix4(board.matrixWorld));
            el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
            el.style.opacity = width > 560 ? clamp(boardOn * 2 - 1) : 0;
        });
        let top = 0;
        modules.forEach((g, k) => { if (g.userData.glow > modules[top].userData.glow) top = k; });
        agentLabels.forEach((el, k) => {
            const g = modules[k];
            const narrow = width < 600;
            const above = narrow || k % 2 === 0;
            const [x, y] = project(tmp.set(g.userData.x, g.position.y + (above ? 0.62 : -0.6), 0));
            el.style.transform = `translate(${x}px, ${y}px) translate(-50%, ${above ? '-100%' : '0'})`;
            const lit = g.userData.glow > 0.4;
            el.style.opacity = clamp(agentsOn * 2 - 1) * (narrow ? (k === top ? 1 : 0) : 1);
            el.classList.toggle('lit', lit);
        });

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
        const run = story.offsetHeight - window.innerHeight;
        const top = story.getBoundingClientRect().top + window.scrollY;
        window.scrollTo({ top: top + run * ((k + 0.5) / 3.6), behavior: 'smooth' });
    }));

    let visible = true;
    new IntersectionObserver((en) => { visible = en[0].isIntersecting; }).observe(story);
    function loop(now) {
        if (visible && !document.hidden) frame(now);
        requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
    requestAnimationFrame(() => wrap.classList.add('ready'));
}

start();
