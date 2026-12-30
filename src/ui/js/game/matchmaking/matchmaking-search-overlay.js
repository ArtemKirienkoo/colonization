let mmSearchShownAt = 0;
;
let mmFoundNavTimer = null;
;
const MM_MIN_SEARCH_MS = 1500;
;
const MM_FOUND_SHOW_MS = 2000;
;
function showMmSearchOverlay() {
    mmSearchShownAt = Date.now();
    if (mmFoundNavTimer) { clearTimeout(mmFoundNavTimer); mmFoundNavTimer = null; }
    const overlay = document.getElementById('mmSearchOverlay');
    if (!overlay) return;
    const searchState = document.getElementById('mmSearchState');
    const foundState = document.getElementById('mmFoundState');
    if (searchState) searchState.style.display = 'block';
    if (foundState) foundState.style.display = 'none';
    const statusEl = document.getElementById('mmSearchStatus');
    if (statusEl) statusEl.textContent = 'Пошук суперника...';
    const queueEl = document.getElementById('mmSearchQueue');
    if (queueEl) queueEl.textContent = 'Гравців у черзі: 1';
    // Приховуємо вікно завершення гри — пошук тепер у власному вікні
    const goOverlay = document.getElementById('gameOverOverlay');
    if (goOverlay) goOverlay.style.display = 'none';
    overlay.style.display = 'flex';
}
;
function hideMmSearchOverlay() {
    const overlay = document.getElementById('mmSearchOverlay');
    if (overlay) overlay.style.display = 'none';
    if (mmFoundNavTimer) { clearTimeout(mmFoundNavTimer); mmFoundNavTimer = null; }
}
;
function onMmMatchFound(data) {
    // Заповнюємо дані суперника у стані «знайдено»
    const colorMap = { red: '#e74c3c', blue: '#3498db', yellow: '#f1c40f', green: '#27ae60' };
    const colorNames = { red: 'Червоний', blue: 'Синій', yellow: 'Жовтий', green: 'Зелений' };
    const myColorEl = document.getElementById('mmFoundMyColor');
    const myBoxEl = document.getElementById('mmFoundMyColorBox');
    const oppNameEl = document.getElementById('mmFoundOppName');
    const oppColorEl = document.getElementById('mmFoundOppColor');
    const oppBoxEl = document.getElementById('mmFoundOppColorBox');
    if (myColorEl) myColorEl.textContent = colorNames[data.yourColor] || '';
    // Кружок «Ви» раніше був жорстко зашитий ЖОВТИМ — у матчмейкінгу (red/blue)
    // після «Новий суперник» він показував не той колір, який дістався в новій грі.
    if (myBoxEl) myBoxEl.style.background = colorMap[data.yourColor] || '#888';
    if (oppNameEl) oppNameEl.textContent = (data.opponent && data.opponent.name) || 'Суперник';
    if (oppColorEl) oppColorEl.textContent = colorNames[data.opponent && data.opponent.color] || '';
    if (oppBoxEl) oppBoxEl.style.background = colorMap[data.opponent && data.opponent.color] || '#888';

    const overlay = document.getElementById('mmSearchOverlay');
    const searchVisible = overlay && overlay.style.display !== 'none';
    if (!searchVisible) {
        // Вікно пошуку не відкрите (наприклад, подія прилетіла раніше) — йдемо одразу
        navigateToNewMatch(data.roomCode);
        return;
    }
    // Мін. час у стані «Пошук...», потім «Знайдено» на 2 с — і тільки тоді навігація
    const searchingFor = Date.now() - mmSearchShownAt;
    const remainSearch = Math.max(0, MM_MIN_SEARCH_MS - searchingFor);
    if (mmFoundNavTimer) clearTimeout(mmFoundNavTimer);
    mmFoundNavTimer = setTimeout(() => {
        const searchState = document.getElementById('mmSearchState');
        const foundState = document.getElementById('mmFoundState');
        if (searchState) searchState.style.display = 'none';
        if (foundState) foundState.style.display = 'block';
        mmFoundNavTimer = setTimeout(() => navigateToNewMatch(data.roomCode), MM_FOUND_SHOW_MS);
    }, remainSearch);
}
;
function navigateToNewMatch(roomCode) {
    if (!roomCode) return;
    hideMmSearchOverlay();
    const overlay = document.getElementById('gameOverOverlay');
    if (overlay) overlay.style.display = 'none';
    setGameMenuOpen(false);
    setGamePaused(false);
    try { audioManager.stopVictoryTheme(); } catch (e) {}
    try { audioManager.stopDefeatTheme(); } catch (e) {}
    window.location.href = 'index.html?mode=matchmaking&code=' + encodeURIComponent(roomCode);
}
