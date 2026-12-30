function setupMatchmakingGameHandlers() {
    registerMatchmakingGameStartHandlers();
    registerMatchmakingLobbyStartHandlers();
    registerMatchmakingDiceHandlers();
    registerMatchmakingInitialBuildHandlers();
    registerMatchmakingTurnHandlers();
    registerMatchmakingStateSyncHandlers();
    registerMatchmakingErrorGameOverHandlers();
    registerMatchmakingQueueHandlers();
    registerMatchmakingResourceSyncHandlers();
    registerMatchmakingDevCardMedalHandlers();
    ;
setTimeout(() => {
        mpClient.socket.emit('matchmaking-player-ready', { roomCode: roomCode });
    }, 1000);
}
