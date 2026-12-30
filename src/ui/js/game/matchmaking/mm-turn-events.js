function registerMatchmakingTurnHandlers() {
mpClient.socket.on('regular-game-start', (data) => {
        console.log('[matchmaking] regular-game-start:', data);
        const overlay = document.getElementById('buildPhaseOverlay');
        if (overlay) overlay.style.display = 'none';
        initialPhase.active = false;
        initialPhase.phase = 'complete';
        if (data && Array.isArray(data.turnOrder)) {
            turnOrder = data.turnOrder;
        }
        const rollBtn = document.getElementById('rollBtn');
        if (rollBtn) rollBtn.disabled = false;
        updateTurnOrderPanel();
    });
;
mpClient.socket.on('your-turn', (data) => {
        console.log('[matchmaking] your-turn:', data);
        showYourTurn(data);
    });
;
mpClient.socket.on('waiting-for-turn', (data) => {
        console.log('[matchmaking] waiting-for-turn:', data);
        showWaitingForTurn(data);
    });
;
mpClient.socket.on('turn-ended', (data) => {
        console.log('[matchmaking] turn-ended:', data);
        showWaitingForTurn({ currentPlayerId: data.nextPlayerId });
    });
}
