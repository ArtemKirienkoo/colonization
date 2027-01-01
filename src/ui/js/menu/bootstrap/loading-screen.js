(function bootServerLoading() {
    const loadingScreen = document.getElementById('serverLoadingScreen');

    // Return from game to room (?mode=multiplayer&code=...) - skip loading screen.
    const urlMode = new URLSearchParams(window.location.search).get('mode');
    if (urlMode === 'multiplayer') {
        if (loadingScreen) loadingScreen.remove();
        document.body.classList.remove('boot-loading');
        return;
    }

    const fillEl = document.getElementById('serverProgressFill');
    const percentEl = document.getElementById('serverLoadingPercent');
    const SERVER_URL = 'https://colonization.onrender.com';
    // Render free cold start 30-60s. We wait for a real response, but with no
    // artificial delays and no aborting of the wake-up request.
    const SERVER_TIMEOUT_MS = 75000;

    let progress = 0;
    let target = 10;
    let finished = false;
    const startedAt = Date.now();

    function renderProgress(p) {
        const value = p !== undefined ? p : progress;
        if (fillEl) fillEl.style.width = value + '%';
        if (percentEl) percentEl.textContent = Math.round(value) + '%';
    }

    // Fast crawl to 90% so it feels instant; 100% only when server answered.
    const CRAWL_MAX = 90;
    const moveTimer = setInterval(() => {
        if (finished) return;
        const elapsedSec = (Date.now() - startedAt) / 1000;
        // Reach ~60% in 2s, ~80% in 5s, ~90% slowly after.
        const crawlTarget = CRAWL_MAX * (1 - Math.exp(-elapsedSec / 2.2));
        if (crawlTarget > target) target = crawlTarget;
        progress += (target - progress) * 0.18;
        renderProgress();
    }, 40);

    function finish() {
        if (finished) return;
        finished = true;
        clearInterval(moveTimer);
        renderProgress(100);
        if (loadingScreen) {
            loadingScreen.classList.add('fade-out');
            setTimeout(() => {
                document.body.classList.remove('boot-loading');
                loadingScreen.style.display = 'none';
                loadingScreen.remove();
            }, 650);
        } else {
            document.body.classList.remove('boot-loading');
        }
    }

    // Single wake-up request (NOT aborted) - aborting would cancel Render wake.
    // no-cors: we only need to know the server responded at network level.
    const wake = fetch(SERVER_URL, { method: 'GET', mode: 'no-cors', cache: 'no-store' })
        .then(() => true)
        .catch(() => false);

    const timeout = new Promise(resolve => setTimeout(() => resolve(false), SERVER_TIMEOUT_MS));

    Promise.race([wake, timeout]).then(() => finish());
})();
;
const CLOUD_SERVER_URL = sessionStorage.getItem('serverUrl') || 'https://colonization.onrender.com';
;
setInterval(() => {
    try { fetch(CLOUD_SERVER_URL, { mode: 'no-cors', cache: 'no-store' }); } catch (_) {}
}, 4 * 60 * 1000);
