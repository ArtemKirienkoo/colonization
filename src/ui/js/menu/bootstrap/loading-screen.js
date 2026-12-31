(function bootServerLoading() {
            const loadingScreen = document.getElementById('serverLoadingScreen');

            // Якщо це повернення з гри назад у кімнату (?mode=multiplayer&code=...)
            // — екран загрузки не потрібен, кімната має відкритись одразу
            const urlMode = new URLSearchParams(window.location.search).get('mode');
            if (urlMode === 'multiplayer') {
                if (loadingScreen) loadingScreen.remove();
                document.body.classList.remove('boot-loading');
                return;
            }

            const fillEl = document.getElementById('serverProgressFill');
            const percentEl = document.getElementById('serverLoadingPercent');
            const SERVER_URL = 'https://colonization.onrender.com';
            const HEALTH_URL = SERVER_URL + '/health';
            // Render free прокидається 30–60 с: даємо достатній ліміт, але
            // закриваємо екран МИТТЄВО, щойно сервер відповів (без зайвих затримок).
            const SERVER_TIMEOUT_MS = 75000;
            const PING_TIMEOUT_MS = 1800;
            const POLL_INTERVAL_MS = 300;

            let progress = 0;
            let target = 10;
            let finished = false;
            const startedAt = Date.now();

            function renderProgress(p) {
                const value = p !== undefined ? p : progress;
                if (fillEl) fillEl.style.width = value + '%';
                if (percentEl) percentEl.textContent = Math.round(value) + '%';
            }

            // Смуга повзе до 92%, поки сервер запускається; 100% — лише
            // коли сервер справді відповів.
            const CRAWL_MAX = 92;
            const CRAWL_SPEED = 13;
            const moveTimer = setInterval(() => {
                if (finished) return;
                const elapsedSec = (Date.now() - startedAt) / 1000;
                const crawlTarget = CRAWL_MAX * (1 - Math.exp(-elapsedSec / CRAWL_SPEED));
                if (crawlTarget > target) target = crawlTarget;
                progress += (target - progress) * 0.05;
                renderProgress();
            }, 50);

            // Пінг: будь-яка HTTP-відповідь (навіть 404 з /health) = сервер живий.
            // Короткий abort-таймаут, щоб не чекати 8 с на кожній невдалій спробі.
            async function pingOnce(url) {
                const controller = new AbortController();
                const abortTimer = setTimeout(() => controller.abort(), PING_TIMEOUT_MS);
                try {
                    await fetch(url, { method: 'GET', mode: 'no-cors', cache: 'no-store', signal: controller.signal });
                    return true;
                } catch (_) {
                    return false;
                } finally {
                    clearTimeout(abortTimer);
                }
            }

            async function pingServer() {
                if (await pingOnce(HEALTH_URL)) return true;
                return pingOnce(SERVER_URL);
            }

            // Починаємо пробуджувати Render негайно (не чекаємо window.load —
            // там 16 МБ фонового відео), і опитуємо часто, щоб зловити
            // момент готовності одразу, без зайвих секунд.
            async function waitServerReady() {
                const deadline = Date.now() + SERVER_TIMEOUT_MS;
                while (Date.now() < deadline) {
                    if (await pingServer()) return true;
                    await new Promise(r => setTimeout(r, POLL_INTERVAL_MS));
                }
                return false;
            }

            function finish() {
                if (finished) return;
                finished = true;
                clearInterval(moveTimer);

                // Жодних штучних анімацій: сервер готовий -> одразу 100% і меню.
                renderProgress(100);
                document.body.classList.remove('boot-loading');
                if (loadingScreen) {
                    loadingScreen.style.display = 'none';
                    setTimeout(() => loadingScreen.remove(), 40);
                }
            }

            waitServerReady().then(finish);
        })();
;
const CLOUD_SERVER_URL = sessionStorage.getItem('serverUrl') || 'https://colonization.onrender.com';
;
setInterval(() => {
            try { fetch(CLOUD_SERVER_URL, { mode: 'no-cors', cache: 'no-store' }); } catch (_) {}
        }, 4 * 60 * 1000);
