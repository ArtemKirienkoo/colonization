function registerMatchmakingInitialBuildHandlers() {
mpClient.socket.on('initial-build-your-turn', (data) => {
        console.log('[matchmaking] initial-build-your-turn:', data);
        const overlay = document.getElementById('buildPhaseOverlay');
        if (overlay) overlay.style.display = 'none';
        initialPhase.canBuild = true;
        updateTurnOrderPanel();
    });
;
mpClient.socket.on('initial-build-waiting', (data) => {
        console.log('[matchmaking] initial-build-waiting:', data);
        initialPhase.canBuild = false;
        setBuildMode('none');
        const playerInfo = data.order ? data.order.find(p => p.playerId === data.currentPlayerId) : null;
        const name = playerInfo ? 'Гравець ' + playerInfo.playerId.slice(0, 4) : 'Інший гравець';
        updateTurnOrderPanel();
    });
;
mpClient.socket.on('initial-build-next-player', (data) => {
        console.log('[matchmaking] initial-build-next-player:', data);
        initialPhase.currentIndex = data.currentIndex || 0;
        if (data.order) {
            initialPhase.buildOrder = data.order;
        }
        updateTurnOrderPanel();
        const playerInfo = data.order ? data.order.find(p => p.playerId === data.currentPlayerId) : null;
        const name = playerInfo ? 'Гравець ' + playerInfo.playerId.slice(0, 4) : 'Інший гравець';
    });
;
mpClient.socket.on('initial-build-your-done', (data) => {
        console.log('[matchmaking] initial-build-your-done:', data);
        updateTurnOrderPanel();
    });
}
