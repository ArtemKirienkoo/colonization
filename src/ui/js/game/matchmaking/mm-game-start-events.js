function registerMatchmakingGameStartHandlers() {
mpClient.socket.on('game-started', (data) => {
        console.log('[matchmaking] Game started event (map):', data);
        if (data && data.mapSeed) {
            applyMapToClient(data.mapSeed);
        }
    });
;
mpClient.socket.on('matchmaking-player-ready', (data) => {
        console.log('[matchmaking] Player ready:', data);
    });
}
