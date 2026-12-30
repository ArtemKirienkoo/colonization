function registerDisconnectHandlers(client) {
    client.onPlayerDisconnected((data) => {
        console.log('Player disconnected:', data);
        if (data && data.playerId) {
            if (disconnectActivePlayerId === data.playerId) {
                console.log('[disconnect] duplicate notice for', data.playerId, '- skipped');
                return;
            }
            const player = multiplayerClient?.players?.find(p => p.id === data.playerId);
            const name = player ? player.name : 'Гравець ' + String(data.playerId).slice(0, 4);
            const graceSeconds = (data && data.graceSeconds) ? data.graceSeconds : 60;
            showMessage('⚠️ ' + name + ' відключився. Якщо не повернеться за ' + graceSeconds + ' с — гру буде завершено автоматично');
            startDisconnectTimer(data.playerId, name, graceSeconds, false);
        }
    });
    client.onHostDisconnected((data) => {
        console.log('Host disconnected:', data);
        if (data?.playerId && disconnectActivePlayerId === data.playerId) {
            console.log('[disconnect] duplicate host notice for', data.playerId, '- skipped');
            return;
        }
        const hostGrace = (data && data.graceSeconds) ? data.graceSeconds : 60;
        const hostPlayer = multiplayerClient?.players?.find(p => p.id === data?.playerId);
        const hostName = hostPlayer ? hostPlayer.name : 'Хазяїн';
        showMessage('⚠️ Хазяїн відключився. Якщо не повернеться за ' + hostGrace + ' с — кімнату буде закрито');
        startDisconnectTimer(data?.playerId, hostName, hostGrace, true);
    });
    client.onRoomNotFound((data) => {
        console.log('Room not found:', data);
        clearMatchmakingSession();
        showMessage('🚫 Кімнату не знайдено. Повертаємось у меню...');
        setTimeout(() => {
            window.location.href = 'splash.html';
        }, 1500);
    });
    client.onPlayerReturned((data) => {
        console.log('Player returned:', data);
        if (data && data.roomCode === roomCode) {
            clearDisconnectTimer();
            remapLocalPlayerId(data.previousId, data.playerId);
            updateTurnOrderPanel();
            showMessage('✅ ' + (data.playerName || 'Гравець') + ' повернувся! Гра продовжується.');
        }
    });
    client.onRoomClosed((data) => {
        console.log('Room closed:', data);
        clearDisconnectTimer();
        clearMatchmakingSession();
        showMessage('🚪 ' + ((data && data.message) || 'Кімнату закрито') + '. Повертаємось у меню...');
        const gameOverOverlay = document.getElementById('gameOverOverlay');
        if (gameOverOverlay) gameOverOverlay.style.display = 'none';
        setTimeout(() => {
            window.location.href = isMatchmakingMode ? 'splash.html' : 'splash.html?mode=multiplayer';
        }, 2500);
    });
}
