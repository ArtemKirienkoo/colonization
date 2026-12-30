const Dice3D = (function () {
    // Розкладка граней: локальні нормалі (CSS-система: X праворуч, Y вниз, Z до глядача)
    const FACE_TF = {
        1: 'translateZ(var(--hs))',
        6: 'rotateY(180deg) translateZ(var(--hs))',
        2: 'rotateY(90deg) translateZ(var(--hs))',
        5: 'rotateY(-90deg) translateZ(var(--hs))',
        3: 'rotateX(90deg) translateZ(var(--hs))',
        4: 'rotateX(-90deg) translateZ(var(--hs))'
    };
    const FACE_N = { 1: [0, 0, 1], 6: [0, 0, -1], 2: [1, 0, 0], 5: [-1, 0, 0], 3: [0, -1, 0], 4: [0, 1, 0] };

    // Текстури граней (нарізані tools/make-die-faces.js з атласа кубиків) — замість
    // намальованих кодом піпсів. Прогріваємо їх одразу: background-image
    // завантажується лише коли грань уперше з'являється, тож без прогріву перший
    // кидок показував би порожні грані.
    const DICE_FACE_URL = v => '../../assets/textures/dice/die-' + v + '.png';
    for (let v = 1; v <= 6; v++) { const pre = new Image(); pre.src = DICE_FACE_URL(v); }

    function qAxis(ax, ang) { const h = ang / 2, s = Math.sin(h); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(h)]; }
    function qMul(a, b) {
        return [
            a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
            a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
            a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
            a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
        ];
    }
    function qNorm(q) { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; }
    function qFromTo(a, b) { // найкоротший поворот a -> b
        const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
        if (d > 0.99999) return [0, 0, 0, 1];
        if (d < -0.99999) {
            // Протилежні вектори: перпендикулярна вісь (для a=(0,0,±1) беремо Y!)
            const ax = Math.abs(a[2]) < 0.9 ? [-a[1], a[0], 0] : [0, 1, 0];
            const l = Math.hypot(ax[0], ax[1], ax[2]) || 1;
            return qAxis([ax[0] / l, ax[1] / l, ax[2] / l], Math.PI);
        }
        const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        return qNorm([c[0], c[1], c[2], 1 + d]);
    }
    function qSlerp(a, b, t) {
        let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], bb = b;
        if (d < 0) { bb = [-b[0], -b[1], -b[2], -b[3]]; d = -d; }
        if (d > 0.9995) return qNorm([a[0] + (bb[0] - a[0]) * t, a[1] + (bb[1] - a[1]) * t, a[2] + (bb[2] - a[2]) * t, a[3] + (bb[3] - a[3]) * t]);
        const th = Math.acos(Math.min(1, d)), s = Math.sin(th);
        const w1 = Math.sin((1 - t) * th) / s, w2 = Math.sin(t * th) / s;
        return [a[0] * w1 + bb[0] * w2, a[1] * w1 + bb[1] * w2, a[2] * w1 + bb[2] * w2, a[3] * w1 + bb[3] * w2];
    }
    function qStep(q, w, dt) { // dq/dt = 0.5 * ω(world) ⊗ q
        const dq = qMul([w[0], w[1], w[2], 0], q);
        return qNorm([q[0] + dq[0] * 0.5 * dt, q[1] + dq[1] * 0.5 * dt, q[2] + dq[2] * 0.5 * dt, q[3] + dq[3] * 0.5 * dt]);
    }
    function qToMat3(q) { // CSS matrix3d (колонки по черзі)
        const x = q[0], y = q[1], z = q[2], w = q[3];
        const x2 = x + x, y2 = y + y, z2 = z + z;
        const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
        const R00 = 1 - (yy + zz), R01 = xy - wz, R02 = xz + wy;
        const R10 = xy + wz, R11 = 1 - (xx + zz), R12 = yz - wx;
        const R20 = xz - wy, R21 = yz + wx, R22 = 1 - (xx + yy);
        return [R00, R10, R20, 0, R01, R11, R21, 0, R02, R12, R22, 0, 0, 0, 0, 1];
    }

    const controllers = new Map(); // host -> controller

    function makeCube(stage, s) {
        const cube = document.createElement('div');
        cube.className = 'dice3d-cube';
        cube.style.width = s + 'px';
        cube.style.height = s + 'px';
        cube.style.setProperty('--hs', (s / 2) + 'px');
        for (let v = 1; v <= 6; v++) {
            // Грань = текстура кубика (грань 1 — один піп, грань 6 — шість піпсів);
            // малюнок рамки/ямок уже на ній, CSS-піпсів більше немає.
            const f = document.createElement('div');
            f.className = 'dice3d-face';
            f.style.transform = FACE_TF[v];
            f.style.backgroundImage = "url('" + DICE_FACE_URL(v) + "')";
            cube.appendChild(f);
        }
        stage.appendChild(cube);
        return cube;
    }

    function finalize(c) {
        if (!c.done) {
            c.done = true;
            if (c.onDone) { const f = c.onDone; c.onDone = null; try { f(); } catch (e) { console.warn('Dice3D onDone:', e); } }
        }
        if (c.raf) { cancelAnimationFrame(c.raf); c.raf = null; }
    }

    function ensureStageEl(host) {
        let stage = host.querySelector(':scope > .dice3d-stage');
        if (!stage) {
            stage = document.createElement('div');
            stage.className = 'dice3d-stage';
            host.appendChild(stage);
        }
        return stage;
    }

    function setupStage(stage, isGameArea) {
        if (isGameArea) {
            // Ласка на ВСЮ висоту зони кубиків (над написом суми), в межах панелі:
            // зона тягнеться вниз до кнопок — кубики ніколи не виходять за екран
            stage.style.left = '4px'; stage.style.right = '4px';
            stage.style.top = '4px'; stage.style.bottom = '34px';
            stage.style.height = 'auto';
        } else {
            // П.11: сцена майже в межах вікна кидка (було top -46px — кубики
            // злітали на заголовок/підпис). Розмаху для гравітації вистачає:
            // вікно тепер 116px заввишки, стеля кидка — трохи нижче його верху.
            stage.style.left = '-26px'; stage.style.right = '-26px';
            stage.style.top = '-14px'; stage.style.bottom = '-4px';
            stage.style.height = 'auto';
        }
    }

    function clearStage(host) {
        const c = controllers.get(host);
        if (c) { finalize(c); c.cubes.forEach(el => el.remove()); c.stage.remove(); }
        controllers.delete(host);
        host.classList.remove('dice3d-active');
    }

    // Спокій: два кубики лежать у зоні (вид зверху) з випадковими гранями.
    // Викликається на старті катки/перезапуску — плоскі кубики більше не показуються.
    function rest(host, retryLeft) {
        if (!host) return;
        clearStage(host);
        const isGameArea = host.id === 'diceArea';
        /* п.7: кубики трохи більші (було 30/34) */
        const size = isGameArea ? 36 : 40;
        const stage = ensureStageEl(host);
        setupStage(stage, isGameArea);
        host.classList.add('dice3d-active');
        const rect = stage.getBoundingClientRect();
        const W = rect.width, H = rect.height;
        if (W < 60 || H < 50) {
            // Зона ще не відрендерена (панель у цей момент прихована) — повторюємо
            // спробу, щоб на старті катки ЛЕЖАЛИ 3D-кубики, а не плоскі символи
            const left = (retryLeft === undefined) ? 30 : retryLeft;
            if (left > 0) {
                setTimeout(function () {
                    const cur = controllers.get(host);
                    if (cur && !cur.done) return; // уже летить кидок — не заважаємо
                    rest(host, left - 1);
                }, 120);
            }
            return;
        }
        const floorY = H - size / 2 - 8;
        const rnd = (a, b) => a + Math.random() * (b - a);
        const dice = [];
        [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)].forEach(function (value, i) {
            const el = makeCube(stage, size);
            const q = qMul(qAxis([0, 0, 1], Math.random() * Math.PI * 2), qFromTo(FACE_N[value], [0, 0, 1]));
            // РАНДОМНЕ місце у зоні, рандомна грань зверху; другий — не впритул до першого
            let x = W * 0.4, y = floorY;
            for (let t = 0; t < 24; t++) {
                x = rnd(size, Math.max(size + 1, W - size));
                y = rnd(size, Math.max(size + 1, floorY));
                const prev = dice[0];
                if (!prev || Math.hypot(x - prev.x, y - prev.y) > size * 1.4) break;
            }
            const d = {
                value: value, s: size, delay: 0,
                x: x, y: y, z: 0,
                vx: 0, vy: 0, q: q, w: [0, 0, 0],
                settled: true, done: true, snapT: 1, snapQ0: q, targetQ: q,
                snapX0: 0, snapZ0: 0, restX: x,
                el: el
            };
            el.style.visibility = 'visible';
            el.style.transform = 'translate3d(' + (d.x - d.s / 2) + 'px,' + (d.y - d.s / 2) + 'px,0px) matrix3d(' + qToMat3(d.q).join(',') + ')';
            dice.push(d);
        });
        controllers.set(host, { stage: stage, host: host, dice: dice, cubes: dice.map(d => d.el), raf: null, done: true, onDone: null, t: 0, v1: -1, v2: -1 });
    }
    function play(host, v1, v2, opts) {
        if (!host) { if (opts && opts.onDone) setTimeout(opts.onDone, 500); return; }
        opts = opts || {};
        // Дедуплікація: подія кидка приходить з ДВОХ підписок (client-обгортка і
        // mpClient.socket) — якщо той самий кидок уже летить, другий виклик ігноруємо
        const prev = controllers.get(host);
        if (prev) {
            if (!prev.done && prev.v1 === v1 && prev.v2 === v2) return;
            finalize(prev); prev.cubes.forEach(el => el.remove()); controllers.delete(host);
        }

        const isGameArea = host.id === 'diceArea';
        const size = opts.size || (isGameArea ? 30 : 34);
        const stage = ensureStageEl(host);
        setupStage(stage, isGameArea);
        host.classList.add('dice3d-active');

        const rect = stage.getBoundingClientRect();
        const W = rect.width, H = rect.height;
        if (W < 60 || H < 50) {
            // Область недоступна (прихована) — завершуємо без 3D
            clearStage(host);
            if (opts.onDone) setTimeout(opts.onDone, 600);
            return;
        }

        const floorY = H - size / 2 - 8;
        const ceilY = size / 2 + 2;
        const lWall = size / 2 + 3, rWall = W - size / 2 - 3;
        const rnd = (a, b) => a + Math.random() * (b - a);

        const dice = [];
        [v1, v2].forEach(function (value, i) {
            const d = {
                value: value,
                s: size,
                delay: 0,                       // ОБИДВА кубики кидаються ОДНОЧАСНО
                x: lWall + size * 0.12,         // із ЛІВОГО краю зони — та сама точка для обох
                y: H * 0.5,                     // по висоті — центр зони (обидва)
                z: (i === 0 ? -1 : 1) * size * 0.12,
                vx: W * (i === 0 ? rnd(2.1, 2.5) : rnd(1.45, 1.75)),  // СИЛЬНИЙ кидок
                vy: rnd(-140, 140),
                q: qNorm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), rnd(0.5, 1)]),
                w: [0, 0, 0],                   // обертається від КОЧЕННЯ (⊥ руху, ∝ швидкості)
                tw: [rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)], // «кувирок» у польоті, гасне
                entered: true,
                settled: false, done: false, snapT: 0, snapQ0: null, targetQ: null,
                snapX0: 0, snapZ0: 0, restX: W * (i === 0 ? 0.40 : 0.60),
                el: makeCube(stage, size)
            };
            dice.push(d);
        });

        const c = { stage: stage, host: host, dice: dice, cubes: dice.map(d => d.el), raf: null, done: false, onDone: opts.onDone || null, t: 0, v1: v1, v2: v2 };
        controllers.set(host, c);
        let last = performance.now();
        function frame(now) {
            const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000));
            last = now;
            c.t += dt;
            for (const d of dice) {
                if (c.t < d.delay) { d.el.style.visibility = 'hidden'; continue; }
                d.el.style.visibility = 'visible';
                if (d.done) continue;
                if (d.settled) {
                    // Останній «докат»: кубик ще трохи КОТИТЬСЯ вперед і швидко
                    // довертання до потрібної грані — зупинка виглядає природно
                    d.snapT = Math.min(1, d.snapT + dt / 0.3);
                    const k = 1 - Math.pow(1 - d.snapT, 3);
                    d.q = qSlerp(d.snapQ0, d.targetQ, k);
                    const mv = 1 - k;
                    d.x += d.vx * dt * mv; d.y += d.vy * dt * mv;
                    d.vx *= Math.exp(-4 * dt); d.vy *= Math.exp(-4 * dt);
                    d.x = Math.max(lWall, Math.min(rWall, d.x));
                    d.y = Math.max(ceilY, Math.min(floorY, d.y));
                    d.z = d.snapZ0 * (1 - k);
                    if (d.snapT >= 1) { d.done = true; d.q = d.targetQ; d.z = 0; d.vx = 0; d.vy = 0; }
                } else {
                    // КИДОК НА СТІЛ: сильний кидок, довге швидке кочення, відскоки від
                    // країв зони. Зупиняється там, де його зупинило тертя
                    d.tw[0] *= Math.exp(-2.5 * dt); d.tw[1] *= Math.exp(-2.5 * dt); d.tw[2] *= Math.exp(-2.5 * dt);
                    const fr = Math.exp(-1.5 * dt);
                    d.vx *= fr; d.vy *= fr;
                    d.x += d.vx * dt; d.y += d.vy * dt;
                    // КОЧЕННЯ: обертання ⊥ руху, темп ∝ швидкості (до 4 об/с) + гаснучий кувирок
                    const speed = Math.hypot(d.vx, d.vy);
                    if (speed > 2) {
                        const inv = 1 / speed;
                        const wMag = Math.min(26, speed / (d.s * 0.5));
                        d.w = [d.vy * inv * wMag + d.tw[0], -d.vx * inv * wMag + d.tw[1], d.tw[2]];
                    } else { d.w = [d.tw[0], d.tw[1], d.tw[2]]; }
                    d.q = qStep(d.q, d.w, dt);
                    if (d.x > rWall) { d.x = rWall; if (d.vx > 0) { d.vx = -d.vx * 0.62; d.vy = d.vy * 0.9 + rnd(-60, 60); d.tw = [rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)]; } }
                    if (d.x < lWall) { d.x = lWall; if (d.vx < 0) { d.vx = -d.vx * 0.62; d.vy = d.vy * 0.9 + rnd(-60, 60); d.tw = [rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)]; } }
                    if (d.y > floorY) { d.y = floorY; if (d.vy > 0) { d.vy = -d.vy * 0.62; d.vx *= 0.92; } }
                    if (d.y < ceilY) { d.y = ceilY; if (d.vy < 0) { d.vy = -d.vy * 0.62; d.vx *= 0.92; } }
                    // РАННІЙ зупин: якщо кубик проходить канонічну орієнтацію (грань
                    // майже до глядача) на малій швидкості — зупиняємось саме тут,
                    // тоді фінальне доверчення мікроскопічне (без «сальто» на місці)
                    let earlySettle = false;
                    if (c.t > 0.4 && speed < 180) {
                        let bestDot = -2;
                        for (let k2 = 0; k2 < 12; k2++) {
                            const ang = (k2 / 12) * Math.PI * 2;
                            const tq = qMul(qAxis([0, 0, 1], ang), qFromTo(FACE_N[d.value], [0, 0, 1]));
                            const dot2 = Math.abs(d.q[0] * tq[0] + d.q[1] * tq[1] + d.q[2] * tq[2] + d.q[3] * tq[3]);
                            if (dot2 > bestDot) bestDot = dot2;
                        }
                        if (bestDot > 0.96) earlySettle = true;
                    }
                    if (earlySettle || (c.t > 1.0 && speed < 95) || c.t > 3.0) {
                        d.settled = true; d.snapT = 0; d.snapQ0 = d.q;
                        d.snapZ0 = d.z;
                        // невеликий натяг убік руху — кубик «докочується», а не крутиться на місці
                        const dirx = speed > 1 ? d.vx / speed : Math.cos(Math.random() * 6.283);
                        const diry = speed > 1 ? d.vy / speed : Math.sin(Math.random() * 6.283);
                        const sl = Math.max(70, speed * 0.45);
                        d.vx = dirx * sl; d.vy = diry * sl;
                        // МІНІМАЛЬНИЙ «докат»: перебираємо розвороти у площині столу й беремо
                        // той, що найближче до поточної орієнтації — кубик лише трохи
                        // довертається до потрібної грані (жодних «сальто» на місці)
                        let bestA = 0, bestD = 1e9;
                        for (let k2 = 0; k2 < 24; k2++) {
                            const ang = (k2 / 24) * Math.PI * 2;
                            const tq = qMul(qAxis([0, 0, 1], ang), qFromTo(FACE_N[d.value], [0, 0, 1]));
                            const dot2 = Math.abs(d.q[0] * tq[0] + d.q[1] * tq[1] + d.q[2] * tq[2] + d.q[3] * tq[3]);
                            if (1 - dot2 < bestD) { bestD = 1 - dot2; bestA = ang; }
                        }
                        d.targetQ = qMul(qAxis([0, 0, 1], bestA), qFromTo(FACE_N[d.value], [0, 0, 1]));
                    }
                }
            }
            // Зіткнення: ПРУЖНИЙ удар — кубики відскакують один від одного з закруткою.
            // Працює навіть якщо один уже зупинився: другий збиває його, і він котиться далі
            if (dice.length === 2) {
                const a = dice[0], b = dice[1];
                if (c.t >= a.delay && c.t >= b.delay) {
                    const dx = b.x - a.x, dy = b.y - a.y;
                    const dist = Math.hypot(dx, dy);
                    const minD = a.s * 0.96;
                    if (dist < minD) {
                        // Народились з однієї точки — нормаль зіткнення рандомна
                        let nx, ny;
                        if (dist < 0.5) { const an = Math.random() * Math.PI * 2; nx = Math.cos(an); ny = Math.sin(an); }
                        else { nx = dx / dist; ny = dy / dist; }
                        const ov = (minD - dist) / 2;
                        a.x -= nx * ov; a.y -= ny * ov; b.x += nx * ov; b.y += ny * ov;
                        const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
                        if (vn < 0) {
                            const j = -(1 + 0.95) * vn / 2;
                            a.vx -= j * nx; a.vy -= j * ny; b.vx += j * nx; b.vy += j * ny;
                            a.w[2] -= j * 0.15; b.w[2] += j * 0.15;
                            a.tw = [rnd(-12, 12), rnd(-12, 12), rnd(-12, 12)];
                            b.tw = [rnd(-12, 12), rnd(-12, 12), rnd(-12, 12)];
                            // когось збили (навіть уже зупиненого) — котиться далі й
                            // заново плавно зупиняється на СВОЇЙ грані
                            if (a.settled || a.done) { a.settled = false; a.done = false; a.snapT = 0; }
                            if (b.settled || b.done) { b.settled = false; b.done = false; b.snapT = 0; }
                        }
                    }
                }
            }
            for (const d of dice) {
                if (d.el.style.visibility === 'hidden') continue;
                d.el.style.transform = 'translate3d(' + (d.x - d.s / 2) + 'px,' + (d.y - d.s / 2) + 'px,' + d.z + 'px) matrix3d(' + qToMat3(d.q).join(',') + ')';
            }
            if (dice.every(d => d.done)) { finalize(c); return; }
            c.raf = requestAnimationFrame(frame);
        }
        c.raf = requestAnimationFrame(frame);
    }

    return { play: play, rest: rest };
})();
