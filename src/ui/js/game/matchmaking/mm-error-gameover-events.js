function registerMatchmakingErrorGameOverHandlers() {
mpClient.socket.on('action-error', (data) => {
        console.log('[matchmaking] action-error:', data);
        applyServerActionError(data);
    });
;
mpClient.socket.on('game-over', (data) => {
        console.log('[matchmaking] game-over:', data);
        showGameOverOverlay(data);
    });
;
mpClient.socket.on('matchmaking-opponent-left', (data) => {
        console.log('[matchmaking] Opponent left, searching new opponent:', data);
        showMatchmakingOpponentLeft(data);
    });
;
mpClient.socket.on('host-disconnected', (data) => {
        console.log('[matchmaking] host-disconnected:', data);
    });
}
