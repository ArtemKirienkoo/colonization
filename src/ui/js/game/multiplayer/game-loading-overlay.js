let gameLoadingShown = false;
;
function showGameLoadingOverlay() {
    if (gameLoadingShown) return;
    gameLoadingShown = true;
    const ov = document.getElementById('gameLoadingOverlay');
    if (!ov) return;
    ov.classList.remove('fade-out');
    ov.style.display = 'flex';
    const fill = ov.querySelector('.mm-loading-fill');
    if (fill) {
        fill.style.transition = '';
        fill.style.width = '';
        fill.style.animation = 'none';
        void fill.offsetWidth;
        fill.style.animation = '';
    }
    const status = document.getElementById('mmLoadingStatus');
    if (status) status.textContent = 'Підключення гравців...';
}
;
function hideGameLoadingOverlay() {
    if (!gameLoadingShown) return;
    gameLoadingShown = false;
    const ov = document.getElementById('gameLoadingOverlay');
    if (!ov) return;
    const fill = ov.querySelector('.mm-loading-fill');
    if (fill) {
        let currentWidth = '0%';
        try { currentWidth = getComputedStyle(fill).width; } catch (err) {}
        fill.style.animation = 'none';
        fill.style.width = currentWidth;
        void fill.offsetWidth;
        fill.style.transition = 'width 0.45s ease-out';
        fill.style.width = '100%';
    }
    const status = document.getElementById('mmLoadingStatus');
    if (status) status.textContent = 'Готово!';
    setTimeout(() => {
        if (gameLoadingShown) return;
        ov.classList.add('fade-out');
        setTimeout(() => {
            if (gameLoadingShown) return;
            ov.style.display = 'none';
            if (fill) {
                fill.style.transition = '';
                fill.style.width = '';
                fill.style.animation = 'none';
                void fill.offsetWidth;
                fill.style.animation = '';
            }
            if (status) status.textContent = 'Підключення гравців...';
        }, 700);
    }, 650);
}
