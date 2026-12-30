function registerMatchmakingStartGameHandler(socket, dependencies) {
    const { areAllMatchmakingPlayersReady, checkDiceRollsComplete, createDevCardDeck, createServerTopology, generateServerMap, getBuildingsArray, io, isRoomPlayer, rooms } = dependencies;

socket.on('matchmaking-start-game', (data = {}) => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) return;
        const { roomCode } = data;
        const room = rooms.get(roomCode);
        if (!room || !room.isMatchmaking || room.host !== socket.id || !isRoomPlayer(room, socket.id)) return;

        // IDEМПОТЕНТНІСТЬ: якщо гра вже ініціалізована, повторний виклик (подвійний
        // matchmaking-can-start, 15-с фолбек клієнта після втраченого can-start)
        // НЕ має стирати стан. Раніше повторний виклик проходив далі:
        // room.buildings = new Map() стирав УСІ будівлі, поставлені під час
        // початкового будівництва ("поселення не відображаються", "Ви повинні
        // побудувати 1 село та 2 дороги"), а повторний game-started підміняв
        // карту гравцям посеред катки. Тепер лише надсилаємо актуальний стан.
        if (room.gameStarted) {
            console.log('[matchmaking] start-game повторно — надсилаю актуальний стан без скидання');
            socket.emit('game-started', { mapSeed: room.gameState });
            socket.emit('sync-buildings', { buildings: getBuildingsArray(room) });
            return;
        }
        if (!areAllMatchmakingPlayersReady(room)) {
            socket.emit('action-error', { message: 'Дочекайтеся готовності всіх гравців.' });
            return;
        }

        if (!room.gameState) room.gameState = generateServerMap();
        room.topology = createServerTopology(room.gameState);
        if (!room.topology) {
            socket.emit('action-error', { message: 'Не вдалося перевірити ігрове поле.' });
            room.gameState = null;
            return;
        }

        // Initialize game state
        room.status = 'in-game';
        room.gameStarted = true;
        // ВАЖЛИВО: фазу кубиків (gamePhase/diceRolls/initialBuild*/turn*) НЕ скидаємо!
        // Кімната матчмейкінгу створюється одразу у фазі 'dice-roll' (createMatchmakingGame),
        // тож гравці можуть встигнути КИНУТИ КУБИКИ ДО цього обробника — він летить
        // через ~2-3 с після показу вікна (навігація 2 с + matchmaking-player-ready 1 с).
        // Скидання тут стирало вже зроблені кидки і повторно розсилало 'start-dice-phase':
        // саме звідси "друге вікно кубиків" і тупік, коли вікно не закривається.
        room.buildings = new Map();
        room.largestArmy = { holderId: null, level: 0 };
        room.longestRoad = { holderId: null, level: 0 };
        room.winnerId = null;
        room.restartReady = new Set();
        room.restarting = false;
        room.restartBlocked = false;
        room.playerVP = new Map();
        room.playerResources = new Map();
        room.freeRoads = new Map();
        room.turnNumber = 0;
        room.pendingKnightCards = new Map();

        // Initialize robber on desert hex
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

        // Initialize dev card deck
        room.devCardDeck = createDevCardDeck();

        // Initialize player resources and dev card hands
        for (const p of room.players) {
            room.devCardHands.set(p.id, []);
            room.knightCards.set(p.id, 0);
            room.playerResources.set(p.id, { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 });
            room.playerVP.set(p.id, 0);
        }

        console.log('[matchmaking] Game starting:', roomCode);

        // Навігаційне вікно в МАТЧМЕЙКІНЗІ НЕ потрібне: усі вже реджойнулись
        // (matchmakingHandshakeDone) ДО старту катки, ніхто не переїжджає
        // splash -> index. Grace=0, інакше справжній вихід в перші 20 с фази
        // кубиків залишався БЕЗ сповіщення «Гравець відключився» + відліку.
        room.navigationGraceUntil = 0;

        // Send game-started event first (for map deserialization)
        io.to(roomCode).emit('game-started', { mapSeed: room.gameState || {} });

        // Notify both players to start the game
        io.to(roomCode).emit('matchmaking-game-started', {
            roomCode,
            mapSeed: room.gameState,
            players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color }))
        });

        // Start dice phase — ЛИШЕ якщо фаза кубиків ще триває.
        // Якщо обидва встигли кинути до цього моменту, фаза вже 'initial-build':
        // повторна подія не потрібна (клієнти вже будують) і раніше саме вона
        // заново відкривала вікно кубиків. Додаємо актуальні diceRolls, щоб
        // пізно підключений клієнт бачив уже зроблені кидки.
        if (room.gamePhase === 'dice-roll') {
            // Якщо ВСІ вже встигли кинути, поки карта летіла — гейт у 'dice-roll'
            // чекав саме на цю карту: одразу починаємо початкове будівництво.
            if (room.diceRolls.size >= room.players.length) {
                console.log('[matchmaking] карта надійшла після того, як всі кинули — стартую initial-build');
                checkDiceRollsComplete(roomCode, room);
            } else {
                io.to(roomCode).emit('start-dice-phase', {
                    players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color })),
                    diceRolls: Array.from(room.diceRolls.entries()).map(([playerId, total]) => ({ playerId, total }))
                });
            }
        }
    });
}

module.exports = { registerMatchmakingStartGameHandler };
