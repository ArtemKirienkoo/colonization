const gameMenuBtn = document.getElementById('gameMenuBtn');
;
const gameMenuPopup = document.getElementById('gameMenuPopup');
;
function setGameMenuOpen(open) {
    gameMenuBtn.classList.toggle('active', open);
    gameMenuPopup.classList.toggle('active', open);
    document.body.classList.toggle('game-menu-open', open);
}
;
function setGamePaused(paused) {
    isPaused = paused;
    document.body.classList.toggle('is-paused', paused);
}
;
gameMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    audioManager.playClickSound();
    const opening = !gameMenuPopup.classList.contains('active');
    setGameMenuOpen(opening);
    setGamePaused(opening);
});
;
let wasPausedBeforeSettings = false;
;
document.getElementById('menuSettings').addEventListener('click', () => {
    audioManager.playClickSound();
    wasPausedBeforeSettings = isPaused;
    setGameMenuOpen(false);
    document.getElementById('settingsModal').style.display = 'flex';
});
;
document.getElementById('backFromSettings').addEventListener('click', (e) => {
    e.stopPropagation(); // Зупиняє спливання, щоб глобальний click не зняв active з меню
    audioManager.playClickSound();
    document.getElementById('settingsModal').style.display = 'none';
    if (wasPausedBeforeSettings) {
        setGameMenuOpen(true);
        setGamePaused(true);
    } else {
        setGameMenuOpen(false);
        setGamePaused(false);
    }
});
;
document.getElementById('volumeBtn').addEventListener('click', () => {
    audioManager.playClickSound();
    // Зберігаємо, з якого вікна ми зайшли (з паузи чи з головного меню)
    // Тільки якщо ще не збережено (наприклад, при прямому переході з гри)
    if (!settingsPreviousState) {
        settingsPreviousState = isPaused ? 'pause' : 'menu';
    }
    document.getElementById('settingsModal').style.display = 'none';
    document.getElementById('volumeModal').style.display = 'flex';
});
;
document.getElementById('backFromVolume').addEventListener('click', () => {
    audioManager.playClickSound();
    document.getElementById('volumeModal').style.display = 'none';
    document.getElementById('settingsModal').style.display = 'flex';
});
;
document.getElementById('menuExit').addEventListener('click', () => {
    audioManager.playClickSound();
    setGameMenuOpen(false);
    setGamePaused(false);
    window.__exitMultiplayer && window.__exitMultiplayer();
    window.location.href = 'splash.html';
});
;
window.__exitMultiplayer = () => {
    try {
        if (isMultiplayer && multiplayerClient && roomCode) {
            // Сповістити присутність: акаунт більше не в катці, інакше в списку
            // «новий суперник» гравець залишався з позначкою inGame після виходу
            try {
                const acc = JSON.parse(localStorage.getItem('playerAccount'));
                if (acc && acc.playerId && multiplayerClient.socket) {
                    multiplayerClient.socket.emit('presence-online', { sessionToken: acc.sessionToken, inGame: false });
                }
            } catch (e) { /* presence — не критично для виходу */ }
            multiplayerClient.leaveRoom();
        }
    } catch (e) {
        console.warn('__exitMultiplayer failed:', e);
    }
};
;
document.getElementById('menuContinue').addEventListener('click', () => {
    audioManager.playClickSound();
    setGameMenuOpen(false);
    setGamePaused(false);
    settingsPreviousState = null;
});
;
function paintRange(el) {
    if (!el || el.type !== 'range') return;
    const min = parseFloat(el.min) || 0;
    const max = isNaN(parseFloat(el.max)) ? 100 : parseFloat(el.max);
    const v = (parseFloat(el.value) - min) / ((max - min) || 100) * 100;
    const p = Math.max(0, Math.min(100, isFinite(v) ? v : 0));
    el.style.background = `linear-gradient(to right, #f6e2a0 0%, #e9c76f ${p * 0.6}%, #c8973a ${p}%, #4a2f18 ${p}%, #2b1a0c 100%)`;
}
;
document.addEventListener('input', e => {
    if (e.target && e.target.type === 'range') paintRange(e.target);
});
