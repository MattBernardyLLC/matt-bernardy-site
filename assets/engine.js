// The engine in the hero: ideas (sticky notes) fly in, pass through a ring of six agents, and leave as leads.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const AGENTS = ['Chief of Staff', 'Content', 'Network', 'Revenue', 'Reviewer', 'Engineer'];
const INK = 0x1e2a32;
const STICKY = 0xffe45c;

function start() {
    const wrap = document.getElementById('engine-3d');
    if (!wrap) return;
    const canvas = wrap.querySelector('canvas');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const small = window.matchMedia('(max-width: 760px)').matches;

    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
        wrap.classList.add('no-webgl');
        return;
    }
    if (!renderer.getContext()) { wrap.classList.add('no-webgl'); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    const lookAt = new THREE.Vector3(0, -0.55, 0);

    scene.add(new THREE.HemisphereLight(0xffffff, 0xcfd7dc, 1.25));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(4, 9, 7);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xfff3c4, 0.9);
    rim.position.set(-6, 3, -5);
    scene.add(rim);

    // Soft floor shadow
    const sc = document.createElement('canvas');
    sc.width = sc.height = 256;
    const g = sc.getContext('2d');
    const grad = g.createRadialGradient(128, 128, 10, 128, 128, 128);
    grad.addColorStop(0, 'rgba(30,42,50,0.30)');
    grad.addColorStop(0.55, 'rgba(30,42,50,0.10)');
    grad.addColorStop(1, 'rgba(30,42,50,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(9, 9),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -0.62;
    scene.add(shadow);

    // The engine: a base plate, a core, and a ring of six agent modules
    const engine = new THREE.Group();
    scene.add(engine);

    const plate = new THREE.Mesh(
        new THREE.CylinderGeometry(3.35, 3.45, 0.14, 96),
        new THREE.MeshStandardMaterial({ color: 0xeef1f3, roughness: 0.7 })
    );
    plate.position.y = -0.52;
    engine.add(plate);

    const groove = new THREE.Mesh(
        new THREE.TorusGeometry(2.35, 0.018, 8, 160),
        new THREE.MeshStandardMaterial({ color: INK, roughness: 0.6 })
    );
    groove.rotation.x = Math.PI / 2;
    groove.position.y = -0.44;
    engine.add(groove);

    const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.62, 64, 32),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0.0 })
    );
    core.position.y = 0.25;
    engine.add(core);

    const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.98, 0.035, 16, 120),
        new THREE.MeshStandardMaterial({ color: STICKY, roughness: 0.4, emissive: STICKY, emissiveIntensity: 0.25 })
    );
    halo.position.y = 0.25;
    engine.add(halo);

    const modules = [];
    const moduleGeo = new RoundedBoxGeometry(1.05, 0.62, 0.62, 5, 0.11);
    const stripGeo = new RoundedBoxGeometry(0.72, 0.07, 0.03, 2, 0.015);
    for (let i = 0; i < AGENTS.length; i++) {
        const a = (i / AGENTS.length) * Math.PI * 2;
        const holder = new THREE.Group();
        holder.position.set(Math.cos(a) * 2.35, 0, Math.sin(a) * 2.35);
        holder.rotation.y = -a + Math.PI / 2;
        const body = new THREE.Mesh(moduleGeo, new THREE.MeshStandardMaterial({ color: INK, roughness: 0.48, metalness: 0.08 }));
        holder.add(body);
        const stripMat = new THREE.MeshStandardMaterial({ color: STICKY, emissive: STICKY, emissiveIntensity: 0.15, roughness: 0.5 });
        const strip = new THREE.Mesh(stripGeo, stripMat);
        strip.position.set(0, 0.08, 0.315);
        holder.add(strip);
        engine.add(holder);
        modules.push({ holder, stripMat, pulse: 0 });
    }

    // Flow paths through the core
    const rand = (min, max) => min + Math.random() * (max - min);
    const paths = [];
    for (let k = 0; k < 7; k++) {
        paths.push(new THREE.CatmullRomCurve3([
            new THREE.Vector3(-9.5, rand(0.2, 2.6), rand(-2.5, 1.5)),
            new THREE.Vector3(-4.4, rand(0.4, 1.6), rand(-1.2, 1.2)),
            new THREE.Vector3(-1.4, rand(0.3, 0.7), rand(-0.4, 0.4)),
            new THREE.Vector3(0, 0.25, 0),
            new THREE.Vector3(1.4, rand(0.0, 0.4), rand(-0.4, 0.4)),
            new THREE.Vector3(4.4, rand(-0.5, 0.6), rand(-1.2, 1.2)),
            new THREE.Vector3(9.5, rand(-1.6, 0.8), rand(-2.0, 1.5)),
        ], false, 'catmullrom', 0.4));
    }

    const N = small ? 34 : 64;
    const notes = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.46, 0.46, 0.016),
        new THREE.MeshStandardMaterial({ color: STICKY, roughness: 0.8, emissive: STICKY, emissiveIntensity: 0.32 }),
        N
    );
    const leads = new THREE.InstancedMesh(
        new RoundedBoxGeometry(0.42, 0.27, 0.05, 2, 0.02),
        new THREE.MeshStandardMaterial({ color: INK, roughness: 0.45 }),
        N
    );
    notes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    leads.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(notes, leads);

    const flow = [];
    for (let i = 0; i < N; i++) {
        flow.push({ path: i % paths.length, t0: Math.random(), speed: rand(0.032, 0.05), spin: rand(0, Math.PI * 2), last: 0 });
    }

    // Labels that follow the modules
    const labelLayer = wrap.querySelector('.engine-labels');
    const labels = AGENTS.map((name) => {
        const el = document.createElement('span');
        el.className = 'engine-label';
        el.textContent = name;
        labelLayer.appendChild(el);
        return el;
    });

    const dummy = new THREE.Object3D();
    const pos = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const ease = (x) => x * x * (3 - 2 * x);
    let width = 0, height = 0;

    function resize() {
        const r = wrap.getBoundingClientRect();
        width = Math.max(1, r.width);
        height = Math.max(1, r.height);
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        const dist = camera.aspect < 1 ? 12.5 : camera.aspect < 1.4 ? 13 : 12;
        camera.position.set(0, 3.1, dist);
        camera.fov = camera.aspect < 1 ? 42 : 30;
        camera.updateProjectionMatrix();
    }

    function frame(time) {
        const s = time / 1000;
        pointer.x += (pointer.tx - pointer.x) * 0.05;
        pointer.y += (pointer.ty - pointer.y) * 0.05;
        const base = camera.position.z;
        camera.position.x = pointer.x * 0.9;
        camera.position.y = 3.1 + pointer.y * 0.5;
        camera.lookAt(lookAt);

        engine.rotation.y = s * 0.09;
        halo.rotation.x = Math.PI / 2 + Math.sin(s * 0.7) * 0.18;
        halo.rotation.y = s * 0.6;

        for (let i = 0; i < N; i++) {
            const f = flow[i];
            const t = (f.t0 + s * f.speed) % 1;
            paths[f.path].getPointAt(t, pos);
            const inbound = t < 0.5;
            // shrink into the core and grow out of it
            const d = Math.abs(t - 0.5);
            const scale = d < 0.08 ? ease(d / 0.08) : 1;
            const edge = Math.min(t, 1 - t);
            const fade = edge < 0.05 ? ease(edge / 0.05) : 1;
            dummy.position.copy(pos);
            dummy.rotation.set(
                Math.sin(s * 1.3 + f.spin) * 0.5,
                Math.sin(s * 0.9 + f.spin * 2) * 0.7 + 0.3,
                Math.sin(s * 1.1 + f.spin) * 0.35
            );
            dummy.scale.setScalar(scale * fade);
            dummy.updateMatrix();
            if (inbound) {
                notes.setMatrixAt(i, dummy.matrix);
                dummy.scale.setScalar(0); dummy.updateMatrix();
                leads.setMatrixAt(i, dummy.matrix);
            } else {
                leads.setMatrixAt(i, dummy.matrix);
                dummy.scale.setScalar(0); dummy.updateMatrix();
                notes.setMatrixAt(i, dummy.matrix);
            }
            // an idea reaching the core lights up the next agent
            if (f.last < 0.5 && t >= 0.5) modules[(i + Math.floor(s)) % modules.length].pulse = 1;
            f.last = t;
        }
        notes.instanceMatrix.needsUpdate = true;
        leads.instanceMatrix.needsUpdate = true;

        const showLabels = width > 640;
        modules.forEach((m, i) => {
            m.pulse *= 0.955;
            m.stripMat.emissiveIntensity = 0.15 + m.pulse * 1.6;
            m.holder.position.y = Math.sin(s * 1.2 + i) * 0.03;
            if (showLabels) {
                m.holder.getWorldPosition(tmp);
                tmp.y += 0.62;
                tmp.project(camera);
                const x = (tmp.x * 0.5 + 0.5) * width;
                const y = (-tmp.y * 0.5 + 0.5) * height;
                labels[i].style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
                labels[i].style.opacity = tmp.z < 1 ? 1 : 0;
                labels[i].classList.toggle('lit', m.pulse > 0.35);
            } else {
                labels[i].style.opacity = 0;
            }
        });

        renderer.render(scene, camera);
    }

    resize();
    new ResizeObserver(resize).observe(wrap);

    if (reduce) {
        frame(42000);
        wrap.classList.add('ready');
        return;
    }

    window.addEventListener('pointermove', (e) => {
        pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
        pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });

    let visible = true;
    new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; }).observe(wrap);

    const startAt = performance.now();
    function loop(now) {
        if (visible && !document.hidden) frame(now - startAt + 30000);
        requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
    requestAnimationFrame(() => wrap.classList.add('ready'));
}

start();
