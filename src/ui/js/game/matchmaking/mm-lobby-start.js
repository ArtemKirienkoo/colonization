function registerMatchmakingLobbyStartHandlers() {
let matchmakingStarted = false;
;
mpClient.socket.on('matchmaking-can-start', (data) => {
        console.log('[matchmaking] Can start game:', data);

        if (matchmakingStarted) return;
        matchmakingStarted = true;

        mpClient.socket.emit('matchmaking-start-game', { roomCode });
    });
;
mpClient.socket.on('matchmaking-game-started', (data) => {
        console.log('[matchmaking] Game started event received:', data);

        if (matchmakingStarted) return;
        matchmakingStarted = true;

        // Store players data
        if (data.players) {
            sessionStorage.setItem('matchmakingPlayers', JSON.stringify(data.players));
        }
        if (data.mapSeed) {
            sessionStorage.setItem('matchmakingMapSeed', JSON.stringify(data.mapSeed));
        }
    });
}
