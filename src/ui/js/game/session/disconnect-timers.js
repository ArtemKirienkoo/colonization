let disconnectTimerId = null;
;
let disconnectCountdownId = null;
;
let disconnectActivePlayerId = null;
;
function startDisconnectTimer(playerId, name, graceSeconds, isHost) {
    clearDisconnectTimer();
    disconnectActivePlayerId = playerId;
    const overlay = document.getElementById('disconnectOverlay');
    const title = document.getElementById('disconnectTitle');
    const nameEl = document.getElementById('disconnectName');
    const hint = document.getElementById('disconnectHint');
    if (isHost) {
        title.textContent = '⚠️ Хазяїн відключився';
        hint.textContent = 'секунд до закриття кімнати';
    } else {
        title.textContent = '⚠️ Гравець відключився';
        hint.textContent = 'секунд до автоматичного завершення гри';
    }
    nameEl.textContent = name || ('Гравець ' + String(playerId).slice(0, 4));
    overlay.style.display = 'flex';
    let remaining = graceSeconds || 60;
    const cdEl = document.getElementById('disconnectCountdown');
    cdEl.textContent = remaining;
    cdEl.classList.toggle('urgent', remaining <= 10);
    disconnectCountdownId = setInterval(() => {
        remaining--;
        if (remaining <= 0) { clearInterval(disconnectCountdownId); disconnectCountdownId = null; cdEl.textContent = '0'; return; }
        cdEl.textContent = remaining;
        cdEl.classList.toggle('urgent', remaining <= 10);
    }, 1000);
    disconnectTimerId = setTimeout(() => clearDisconnectTimer(), (graceSeconds || 60) * 1000 + 5000);
}
;
function clearDisconnectTimer() {
    if (disconnectTimerId) { clearTimeout(disconnectTimerId); disconnectTimerId = null; }
    if (disconnectCountdownId) { clearInterval(disconnectCountdownId); disconnectCountdownId = null; }
    disconnectActivePlayerId = null;
    const overlay = document.getElementById('disconnectOverlay');
    if (overlay) overlay.style.display = 'none';
}
;
function remapLocalPlayerId(oldId, newId) {
    if (!oldId || !newId || oldId === newId) return;
    if (Array.isArray(turnOrder)) {
        for (let i = 0; i < turnOrder.length; i++) {
            if (turnOrder[i] === oldId) turnOrder[i] = newId;
        }
    }
    if (currentTurnPlayerId === oldId) {
        currentTurnPlayerId = newId;
    }
    if (Array.isArray(initialPhase.buildOrder)) {
        initialPhase.buildOrder.forEach(b => { if (b && b.playerId === oldId) b.playerId = newId; });
    }
    if (initialPhase.diceRolls instanceof Map && initialPhase.diceRolls.has(oldId)) {
        initialPhase.diceRolls.set(newId, initialPhase.diceRolls.get(oldId));
        initialPhase.diceRolls.delete(oldId);
    }
    if (playerVPs instanceof Map && playerVPs.has(oldId)) {
        playerVPs.set(newId, playerVPs.get(oldId));
        playerVPs.delete(oldId);
    }
    if (typeof gameState !== 'undefined' && gameState && gameState.knightCards instanceof Map && gameState.knightCards.has(oldId)) {
        gameState.knightCards.set(newId, gameState.knightCards.get(oldId));
        gameState.knightCards.delete(oldId);
    }
    // Страхівка: якщо повний список гравців ще не долетів ('player-joined'),
    // хоча б ремапнемо id у наявному, щоб пошук за новим id одразу знаходив запис
    if (multiplayerClient && Array.isArray(multiplayerClient.players)) {
        multiplayerClient.players.forEach(pl => { if (pl && pl.id === oldId) pl.id = newId; });
    }
}
;
function clearMatchmakingSession() {
    try {
        ['matchmakingRoomCode', 'matchmakingPlayerColor', 'matchmakingOpponent',
         'matchmakingPlayers', 'matchmakingMapSeed'].forEach(k => sessionStorage.removeItem(k));
    } catch (e) { /* ігноруємо */ }
}
