function makeResetRoomForRestart(dependencies) {
    const { services } = dependencies;
    const { generateServerMap, createServerTopology, io, getRoomsList } = dependencies;
    return (function resetRoomForRestart(roomCode, room) {
    // If a player left during game-over, restart is blocked
    if (room.restartBlocked) {
        console.log('[server] Restart blocked: a player left during game-over');
        return;
    }
    
    // Reset all game state
    room.status = 'in-game';
    room.gameStarted = true;
    room.gameState = generateServerMap();
    room.topology = createServerTopology(room.gameState);
    room.gamePhase = 'dice-roll';
    room.diceRolls = new Map();
    room.initialBuildOrder = [];
    room.currentInitialBuildIndex = 0;
    room.initialBuildRoundComplete = false;
    room.turnOrder = [];
    room.currentTurnIndex = 0;
    room.turnState = {
        diceRolled: false,
        actionsLocked: true,
        robberMovePending: false,
        roadsCardUsed: false
    };
    room.freeRoads = new Map();
    room.turnNumber = 0;
    room.buildings = new Map();
    room.robber = { hexKey: null, placedBy: null };
    room.devCardHands = new Map();
    room.knightCards = new Map();
    room.largestArmy = { holderId: null, level: 0 };
    room.longestRoad = { holderId: null, level: 0 };
    room.winnerId = null;
    room.restartReady = new Set();
    room.restarting = false;
    room.playerVP = new Map();
    room.playerResources = new Map();
    room.pendingKnightCards = new Map();
    // Initialize player resources for all players
    for (const p of room.players) {
        room.playerResources.set(p.id, { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 });
        room.devCardHands.set(p.id, []);
        room.knightCards.set(p.id, 0);
        room.playerVP.set(p.id, 0);
    }
    
    // Initialize dev card deck
    room.devCardDeck = services.createDevCardDeck();
    // NOTE: No cards are dealt at game start - players must BUY dev cards
    // with resources (geese + water + stone) during the game.
    
    // Find desert hex for robber initial position
    let desertHexKey = '0,0,0';
    if (room.gameState && room.gameState.resources) {
        for (const [key, res] of Object.entries(room.gameState.resources)) {
            if (res === 'desert') {
                desertHexKey = key;
                break;
            }
        }
    }
    room.robber = { hexKey: desertHexKey, placedBy: null };
    
    // Notify all players that restart is happening
    io.to(roomCode).emit('restart-started', {
        message: 'Гра перезапускається!',
        players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color }))
    });
    
    // Send new game state
    io.to(roomCode).emit('game-started', { mapSeed: room.gameState || {} });
    io.to(roomCode).emit('start-dice-phase', {
        players: room.players.map(p => ({ id: p.id, name: p.name }))
    });
    
    // Sync the robber position (desert hex) to ALL clients so the robber
    // token appears on the new board after restart. Must be sent AFTER
    // 'game-started' so clients already render the new map.
    io.to(roomCode).emit('robber-synced', { robber: room.robber });
    
    // Update room list
    io.emit('rooms-list', getRoomsList());
});
}

function createRestartService(dependencies) {
    return {
        resetRoomForRestart: makeResetRoomForRestart(dependencies)
    };
}

module.exports = { createRestartService };
