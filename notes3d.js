// Hero scene: sticky notes start as a loose cloud, then fly into a three-column board as the
// visitor scrolls. Most notes drop away; the ones that matter line up. Runs on three.js.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

const stage = document.querySelector('.stage');
const canvas = document.getElementById('notes');
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function fail() { document.documentElement.classList.add('no-webgl'); }

function start() {
    window.__notes3d = true;
    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) { fail(); return; }
    if (!renderer.getContext()) { fail(); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xeef1f3, 18, 40);
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);

    scene.add(new THREE.HemisphereLight(0xffffff, 0xcfd6db, 2.1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(6, 9, 12);
    scene.add(sun);

    // Four handwritten-looking variants in one texture, picked per note.
    function scribbles() {
        const c = document.createElement('canvas');
        c.width = c.height = 512;
        const g = c.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, 512, 512);
        g.lineCap = 'round';
        g.strokeStyle = 'rgba(30,42,50,0.72)';
        let seed = 7;
        const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        for (let q = 0; q < 4; q++) {
            const ox = (q % 2) * 256, oy = Math.floor(q / 2) * 256;
            const lines = [3, 4, 2, 5][q];
            for (let l = 0; l < lines; l++) {
                const y = oy + 52 + l * 36;
                const len = 120 + rnd() * 90;
                g.lineWidth = 5 + rnd() * 2;
                g.beginPath();
                g.moveTo(ox + 34, y);
                for (let x = 0; x < len; x += 10) {
                    g.lineTo(ox + 34 + x, y + Math.sin(x * 0.18 + rnd() * 3) * 4 + (rnd() - 0.5) * 3);
                }
                g.stroke();
            }
            if (q === 1) { g.lineWidth = 6; g.beginPath(); g.arc(ox + 200, oy + 190, 26, 0, Math.PI * 1.85); g.stroke(); }
        }
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        return t;
    }

    function label(text) {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 160;
        const g = c.getContext('2d');
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, 512, 160);
        g.fillStyle = '#1e2a32';
        g.font = '700 72px "Schibsted Grotesk", system-ui, sans-serif';
        g.textBaseline = 'middle';
        g.fillText(text, 36, 84);
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        return t;
    }

    const mobile = () => window.innerWidth < 760;
    const COUNT = mobile() ? 80 : 130;
    const COLS = 3, WIDE = 3, ROWS = 5;
    const KEEP = COLS * WIDE * ROWS; // 45 notes make the board
    const SIZE = 0.86, STEP = 0.98, GAP = 0.62;

    const geo = new THREE.BoxGeometry(SIZE, SIZE, 0.025);
    const mat = new THREE.MeshStandardMaterial({ map: scribbles(), roughness: 0.92, metalness: 0 });
    mat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec2 aOff;')
            .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = vMapUv * 0.5 + aOff;\n#endif');
    };
    const mesh = new THREE.InstancedMesh(geo, mat, COUNT);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const offs = new Float32Array(COUNT * 2);

    const palette = [0xffe45c, 0xffe45c, 0xffe45c, 0x9ddbf5, 0xb4f7a8, 0xffb3d9];
    const color = new THREE.Color();
    const notes = [];
    let seed = 42;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

    for (let i = 0; i < COUNT; i++) {
        const keep = i < KEEP;
        const q = Math.floor(rnd() * 4);
        offs[i * 2] = (q % 2) * 0.5;
        offs[i * 2 + 1] = Math.floor(q / 2) * 0.5;
        color.setHex(palette[Math.floor(rnd() * palette.length)]);
        mesh.setColorAt(i, color);
        notes.push({
            keep,
            chaos: new THREE.Vector3(),
            chaosRot: new THREE.Euler((rnd() - 0.5) * 2.2, (rnd() - 0.5) * 2.2, (rnd() - 0.5) * Math.PI * 2),
            spin: new THREE.Vector3((rnd() - 0.5) * 0.25, (rnd() - 0.5) * 0.25, (rnd() - 0.5) * 0.2),
            phase: rnd() * Math.PI * 2,
            delay: rnd() * 0.45,
            tilt: (rnd() - 0.5) * 0.09,
            rx: rnd(), ry: rnd(), rz: rnd(),
            board: new THREE.Vector3(),
        });
    }
    geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(offs, 2));
    scene.add(mesh);

    // Column headers
    const headers = ['Insight', 'Test', 'Scale'].map((t) => {
        const m = new THREE.Mesh(
            new THREE.BoxGeometry(STEP * WIDE - 0.12, 0.7, 0.025),
            new THREE.MeshStandardMaterial({ map: label(t), roughness: 0.9 })
        );
        scene.add(m);
        return m;
    });

    const board = new THREE.Group(); // only used for its transform
    let boardScale = 1;

    function layout() {
        const w = stage.clientWidth, h = window.innerHeight;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        const small = w < 760;
        camera.position.set(0, 0, small ? 30 : 22);
        camera.updateProjectionMatrix();
        scene.fog.near = camera.position.z - 4;
        scene.fog.far = camera.position.z + 18;

        // Visible half-width at z=0, used to keep the cloud right of the headline on wide screens.
        const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
        const halfW = halfH * camera.aspect;

        notes.forEach((n) => {
            if (small) {
                n.chaos.set((n.rx - 0.5) * halfW * 2.1, -halfH * 0.15 + (n.ry - 0.62) * halfH * 1.5, -9 + n.rz * 10);
            } else {
                n.chaos.set(-halfW * 0.15 + n.rx * halfW * 1.3, (n.ry - 0.5) * halfH * 1.8, -10 + n.rz * 12);
            }
        });

        boardScale = small ? 0.62 : 1;
        board.position.set(small ? 0 : halfW * 0.40, small ? -halfH * 0.66 : -0.35, small ? 0 : 0.5);
        board.rotation.set(small ? -0.08 : -0.06, small ? 0 : -0.32, 0);
        board.scale.setScalar(boardScale);
        board.updateMatrixWorld();

        const colW = STEP * WIDE;
        const total = COLS * colW + (COLS - 1) * GAP;
        let k = 0;
        for (let c = 0; c < COLS; c++) {
            const x0 = -total / 2 + c * (colW + GAP) + STEP / 2;
            headers[c].position.set(x0 + STEP, (ROWS * STEP) / 2 + 0.55, 0).applyMatrix4(board.matrixWorld);
            headers[c].quaternion.copy(board.quaternion);
            headers[c].scale.setScalar(boardScale);
            for (let r = 0; r < ROWS; r++) {
                for (let x = 0; x < WIDE; x++) {
                    notes[k].board.set(x0 + x * STEP, (ROWS * STEP) / 2 - STEP / 2 - r * STEP - 0.05, 0).applyMatrix4(board.matrixWorld);
                    k++;
                }
            }
        }
    }

    const m4 = new THREE.Matrix4(), pos = new THREE.Vector3(), quat = new THREE.Quaternion(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
    const scl = new THREE.Vector3(), eul = new THREE.Euler();
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const clamp = (v) => Math.max(0, Math.min(1, v));

    let progress = reduce ? 1 : 0, shown = progress;
    let mx = 0, my = 0, cx = 0, cy = 0;

    function readScroll() {
        if (reduce) return;
        const r = stage.getBoundingClientRect();
        const span = r.height - window.innerHeight;
        progress = clamp(-r.top / (span * 0.85));
    }

    function frame(time) {
        const t = reduce ? 0 : time * 0.001;
        shown += (progress - shown) * (reduce ? 1 : 0.08);
        stage.dataset.beat = shown > 0.55 ? '2' : '1';

        cx += (mx - cx) * 0.05; cy += (my - cy) * 0.05;
        camera.position.x = cx * 0.9;
        camera.position.y = cy * 0.6;
        camera.lookAt(0, 0, 0);

        for (let i = 0; i < COUNT; i++) {
            const n = notes[i];
            const e = ease(clamp((shown - n.delay) / 0.55));
            const drift = 1 - e;
            const dx = Math.sin(t * 0.35 + n.phase) * 0.35 * drift;
            const dy = Math.cos(t * 0.3 + n.phase) * 0.28 * drift;
            eul.set(n.chaosRot.x + n.spin.x * t, n.chaosRot.y + n.spin.y * t, n.chaosRot.z + n.spin.z * t);
            qa.setFromEuler(eul);
            if (n.keep) {
                pos.set(n.chaos.x + dx, n.chaos.y + dy, n.chaos.z).lerp(n.board, e);
                eul.set(0, 0, n.tilt + Math.sin(t * 0.8 + n.phase) * 0.01 * e);
                qb.setFromEuler(eul).premultiply(board.quaternion);
                quat.slerpQuaternions(qa, qb, e);
                scl.setScalar(boardScale * (1 - drift * (1 - 1 / boardScale) ) );
            } else {
                // Noise drifts back and shrinks away
                pos.set(n.chaos.x * (1 + e * 0.6) + dx, n.chaos.y * (1 + e * 0.6) + dy, n.chaos.z - e * 8);
                quat.copy(qa);
                scl.setScalar(Math.max(0.0001, 1 - e));
            }
            m4.compose(pos, quat, scl);
            mesh.setMatrixAt(i, m4);
        }
        mesh.instanceMatrix.needsUpdate = true;

        const h = ease(clamp((shown - 0.55) / 0.3));
        headers.forEach((m) => { m.visible = h > 0.01; m.scale.setScalar(boardScale * (0.6 + 0.4 * h)); m.material.opacity = h; });

        renderer.render(scene, camera);
    }

    headers.forEach((m) => { m.material.transparent = true; });

    let running = false, raf = 0;
    function loop(time) { frame(time); raf = requestAnimationFrame(loop); }
    function play() { if (!running && !reduce) { running = true; raf = requestAnimationFrame(loop); } }
    function pause() { running = false; cancelAnimationFrame(raf); }

    layout();
    readScroll();
    frame(0);

    window.addEventListener('resize', () => { layout(); frame(performance.now()); });
    window.addEventListener('scroll', readScroll, { passive: true });
    window.addEventListener('pointermove', (e) => {
        mx = (e.clientX / window.innerWidth - 0.5) * 2;
        my = -(e.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });

    new IntersectionObserver((entries) => {
        entries.forEach((en) => (en.isIntersecting ? play() : pause()));
    }).observe(stage);

    // Redraw once fonts land so the column labels use the right face.
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => {
            ['Insight', 'Test', 'Scale'].forEach((t, i) => { headers[i].material.map = label(t); headers[i].material.needsUpdate = true; });
            frame(performance.now());
        });
    }
}

if (stage && canvas) start();
