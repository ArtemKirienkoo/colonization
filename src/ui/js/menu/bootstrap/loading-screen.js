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
    const messageEl = document.getElementById('serverLoadingMessage');
    const retryButton = document.getElementById('serverLoadingRetry');
    const continueButton = document.getElementById('serverLoadingContinue');
    const SERVER_TIMEOUT_MS = 75000;

    let progress = 0;
    let target = 10;
    let finished = false;
    let activeAttempt = 0;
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

    function finish(serverReady = true) {
        if (finished) return;
        finished = true;
        clearInterval(moveTimer);
        if (retryButton) retryButton.hidden = true;
        if (continueButton) continueButton.hidden = true;
        if (messageEl) {
            messageEl.textContent = serverReady ? 'Сервер готовий' : 'Запущено офлайн';
        }
        if (serverReady) renderProgress(100);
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

    function showFailure() {
        if (finished) return;
        if (messageEl) messageEl.textContent = 'Не вдалося підключитися до сервера.';
        if (retryButton) retryButton.hidden = false;
        if (continueButton) continueButton.hidden = false;
    }

    function checkServer(attempt) {
        if (finished) return;
        if (messageEl) messageEl.textContent = 'Підключення до сервера...';
        if (retryButton) retryButton.hidden = true;
        if (continueButton) continueButton.hidden = true;

        const healthUrl = new URL('/ready', getGameServerUrl()).href;
        const wake = fetch(healthUrl, { method: 'GET', cache: 'no-store' })
            .then(response => response.ok)
            .catch(() => false);
        let timeoutId;
        const timeout = new Promise(resolve => {
            timeoutId = setTimeout(() => resolve(false), SERVER_TIMEOUT_MS);
        });

        Promise.race([wake, timeout]).then(ready => {
            clearTimeout(timeoutId);
            if (attempt !== activeAttempt || finished) return;
            if (ready) finish();
            else showFailure();
        });
        wake.then(ready => {
            if (ready && attempt === activeAttempt && !finished) finish();
        });
    }

    if (retryButton) {
        retryButton.addEventListener('click', () => {
            activeAttempt++;
            checkServer(activeAttempt);
        });
    }
    if (continueButton) continueButton.addEventListener('click', () => finish(false));

    checkServer(activeAttempt);
})();
;
setInterval(() => {
    fetch(new URL('/ready', getGameServerUrl()).href, { cache: 'no-store' })
        .catch(error => console.warn('Server keep-alive failed:', error.message));
}, 4 * 60 * 1000);
