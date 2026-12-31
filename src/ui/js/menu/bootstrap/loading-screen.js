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
            // Скоротено: cold start Render free 30-60 с, робимо максимум 10 с
            // (раніше було 80 с — «гра довго грузе»).
            const SERVER_TIMEOUT_MS = 10000;

            let progress = 0;
            let target = 10;
            let finished = false;
            const startedAt = Date.now();

            function renderProgress(p) {
                const value = p !== undefined ? p : progress;
                if (fillEl) fillEl.style.width = value + '%';
                if (percentEl) percentEl.textContent = Math.round(value) + '%';
            }

            // Плавне наближення смуги до цільового значення.
            // Ціль росте ПОТИХЕНЬКУ весь час, поки сервер запускається
            // (максимум до 92%), тому полоска не добігає до кінця заздалегідь.
            // До 100% вона піднімається ЛИШЕ тоді, коли сервер готовий.
            const CRAWL_MAX = 92;   // стеля повзучості до готовності сервера
            const CRAWL_SPEED = 13; // чим більше число, тим повільніший ріст
            const moveTimer = setInterval(() => {
                if (finished) return;
                const elapsedSec = (Date.now() - startedAt) / 1000;
                const crawlTarget = CRAWL_MAX * (1 - Math.exp(-elapsedSec / CRAWL_SPEED));
                if (crawlTarget > target) target = crawlTarget;
                progress += (target - progress) * 0.05;
                renderProgress();
            }, 50);

            // Пінг сервера: будь-яка HTTP відповідь означає, що сервер живий
            async function pingServer() {
                try {
                    const controller = new AbortController();
                    const abortTimer = setTimeout(() => controller.abort(), 8000);
                    await fetch(SERVER_URL, { method: 'GET', mode: 'no-cors', cache: 'no-store', signal: controller.signal });
                    clearTimeout(abortTimer);
                    return true;
                } catch (err) {
                    return false;
                }
            }

            // Чекаємо, поки сервер буде повністю доступним (з повторними спробами)
            async function waitServerReady() {
                const deadline = Date.now() + SERVER_TIMEOUT_MS;
                while (Date.now() < deadline) {
                    if (await pingServer()) return true;
                    await new Promise(r => setTimeout(r, 1200));
                }
                return false;
            }

            function finish(serverOnline) {
                if (finished) return;
                finished = true;
                clearInterval(moveTimer);

                // Плавно доводимо полоску до 100% і ОДРАЗУ після цього ховаємо екран.
                // Жодних штучних затримок: 100% означає, що меню готове.
                const FILL_MS = 150; // тривалість фінального заповнення до 100%
                if (fillEl) fillEl.style.transition = 'width ' + FILL_MS + 'ms ease';
                renderProgress(100);

                setTimeout(() => {
                    loadingScreen.classList.add('fade-out');
                    document.body.classList.remove('boot-loading');
                    setTimeout(() => loadingScreen.remove(), 250);
                }, FILL_MS);
            }

            // Готовність DOM/скриптів (НЕ чекаємо на window.load — там 16 МБ відео
            // на фоні, яке гальмує старт на багато секунд).
            const domReady = new Promise(resolve => {
                if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', resolve, { once: true });
                else resolve();
            });
            const pageLoaded = Promise.race([
                domReady,
                new Promise(resolve => setTimeout(resolve, 1500))
            ]);

            // Пробуджуємо хмарний сервер У ФОНІ, але не блокуємо меню:
            // гравець бачить меню за ~0.4 с, а Render прокидається паралельно.
            waitServerReady();
            Promise.all([pageLoaded, new Promise(r => setTimeout(r, 250))]).then(() => finish(false));
        })();
;
const CLOUD_SERVER_URL = sessionStorage.getItem('serverUrl') || 'https://colonization.onrender.com';
;
setInterval(() => {
            try { fetch(CLOUD_SERVER_URL, { mode: 'no-cors', cache: 'no-store' }); } catch (_) {}
        }, 4 * 60 * 1000);
