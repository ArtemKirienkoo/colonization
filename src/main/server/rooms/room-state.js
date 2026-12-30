function createRoomState({
    code,
    name,
    host,
    maxPlayers,
    players,
    gameState,
    status = 'waiting',
    gamePhase = null,
    isMatchmaking = false
}) {
    return {
        code,
        name,
        host,
        maxPlayers,
        players,
        gameState,
        gameStarted: false,
        rejoinTokens: new Map(),
        createdAt: Date.now(),
        status,
        gamePhase,
        diceRolls: new Map(),
        initialBuildOrder: [],
        currentInitialBuildIndex: 0,
        initialBuildRoundComplete: false,
        turnOrder: [],
        currentTurnIndex: 0,
        turnState: {
            diceRolled: false,
            actionsLocked: true,
            robberMovePending: false,
            roadsCardUsed: false
        },
        buildings: new Map(),
        topology: null,
        robber: { hexKey: null, placedBy: null },
        devCardHands: new Map(),
        knightCards: new Map(),
        largestArmy: { holderId: null, level: 0 },
        longestRoad: { holderId: null, level: 0 },
        winnerId: null,
        restartReady: new Set(),
        restarting: false,
        restartBlocked: false,
        playerVP: new Map(),
        playerResources: new Map(),
        freeRoads: new Map(),
        turnNumber: 0,
        pendingKnightCards: new Map(),
        isMatchmaking,
        matchmakingReady: new Set(),
        matchmakingHandshakeDone: !isMatchmaking
    };
}

module.exports = { createRoomState };
