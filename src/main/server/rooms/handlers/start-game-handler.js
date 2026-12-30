function registerStartGameHandler(socket, dependencies) {
    const { createDevCardDeck, createServerTopology, getRoomsList, io, rooms } = dependencies;

socket.on('start-game', (data = {}) => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) return;
        const { roomCode } = data;
        const room = rooms.get(roomCode);
        if (room && room.host === socket.id) {
            if (room.gameStarted) return;
            if (!room.topology) room.topology = createServerTopology(room.gameState);
            if (!room.topology) {
                socket.emit('action-error', { message: 'Не вдалося підготувати ігрове поле.' });
                return;
            }
            // Mark room as in-game
            room.status = 'in-game';
            room.gameStarted = true;
            
            // Initialize game phase
            room.gamePhase = 'dice-roll';
            room.diceRolls = new Map();
            room.initialBuildOrder = [];
            room.currentInitialBuildIndex = 0;
            room.initialBuildRoundComplete = false;
            room.buildings = new Map();

            // Навігаційне вікно: клієнти ЗАРАЗ переїдуть зі splash на index
            // (старі splash-сокети при цьому помруть). Без цього вікна сервер
            // трактував їх як справжні дисконнекти і розсиляв фальшиві
            // «Гравець X відключився» на фазі кубиків.
            // Вікно зникне і раніше 20 с: у rejoin-room grace обнуляється,
            // щойно ВСІ гравці повернулись в катку (інакше реальний вихід
            // на фазі кубиків лишався без сповіщення).
            room.navigationGraceUntil = Date.now() + 20000;

            
            // Reset leftover per-game state from a previous game
            // (e.g., when a new game is started from the room lobby after game-over)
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
            room.largestArmy = { holderId: null, level: 0 };
            room.longestRoad = { holderId: null, level: 0 };
            room.winnerId = null;
            room.restartReady = new Set();
            room.restarting = false;
            room.restartBlocked = false;
            room.playerVP = new Map();
            
            // Initialize robber on desert hex (desert is always at center 0,0,0 in generateMap)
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
            room.devCardHands = new Map();
            room.knightCards = new Map();
            room.playerResources = new Map();
            
            // Initialize dev card deck (shared among all players)
            room.devCardDeck = createDevCardDeck();
            
            // Initialize dev card hands for all players
            for (const p of room.players) {
                room.devCardHands.set(p.id, []);
                room.knightCards.set(p.id, 0);
                room.playerResources.set(p.id, { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 });
            }
            // NOTE: No cards are dealt at game start - players must BUY dev cards
            // with resources (geese + water + stone) during the game.
            
            // Send map seed for synchronization
            const mapSeed = room.gameState || {
                center: {q:0,r:0,s:0},
                ring1: [],
                ring2: [],
                ring3: [],
                resources: {},
                numbers: {}
            };
            
            // Notify all players to start dice phase
            io.to(roomCode).emit('game-started', { mapSeed });
            io.to(roomCode).emit('start-dice-phase', { 
                players: room.players.map(p => ({ id: p.id, name: p.name }))
            });
            
            // Update room list for all clients
            io.emit('rooms-list', getRoomsList());
        }
    });
}

module.exports = { registerStartGameHandler };
