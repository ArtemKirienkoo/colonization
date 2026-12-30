// Сервіс швидкої гри (matchmaking): черга, активні матчмейкінг-кімнати та їх очищення.
const { createRoomState } = require('../rooms/room-state');

function createMatchmakingService({
    io,
    rooms,
    generateRoomCode,
    generateServerMap,
    createServerTopology,
    createRejoinToken,
    normalizeDisplayName,
    closeRoomAutomatically,
    roomCloseHooks
}) {
    const matchmakingQueue = [];
    const matchmakingGames = new Map();

    if (roomCloseHooks && typeof roomCloseHooks.add === 'function') {
        roomCloseHooks.add((code) => matchmakingGames.delete(code));
    }
    const mmSweepTimer = setInterval(() => {
        for (const code of Array.from(matchmakingGames.keys())) {
            if (!rooms.has(code)) matchmakingGames.delete(code);
        }
    }, 30 * 1000);
    if (mmSweepTimer && typeof mmSweepTimer.unref === 'function') mmSweepTimer.unref();

    function removeFromMatchmakingQueue(socketId) {
        const index = matchmakingQueue.findIndex(player => player.socketId === socketId);
        if (index !== -1) matchmakingQueue.splice(index, 1);
    }

    function findActiveRoomForPlayer(socketId) {
        for (const room of rooms.values()) {
            if (room.status === 'game-over') continue;
            if (!room.gamePhase && !room.isMatchmaking) continue;
            if (room.players.some(player => player.id === socketId)) return room;
        }
        return null;
    }

    function createMatchmakingGame(player1, player2) {
        player1.playerName = normalizeDisplayName(player1.playerName, 'Гравець', 32);
        player2.playerName = normalizeDisplayName(player2.playerName, 'Гравець', 32);
        const roomCode = generateRoomCode();

        const room = createRoomState({
            code: roomCode,
            name: 'Швидка гра',
            host: player1.socketId,
            maxPlayers: 2,
            players: [
                {
                    id: player1.socketId,
                    name: player1.playerName,
                    isHost: true,
                    color: 'red',
                    avatar: player1.avatar
                },
                {
                    id: player2.socketId,
                    name: player2.playerName,
                    isHost: false,
                    color: 'blue',
                    avatar: player2.avatar
                }
            ],
            gameState: generateServerMap(),
            status: 'in-game',
            gamePhase: 'dice-roll',
            isMatchmaking: true
        });
        room.topology = createServerTopology(room.gameState);
        room.rejoinTokens.set(player1.socketId, createRejoinToken());
        room.rejoinTokens.set(player2.socketId, createRejoinToken());

        rooms.set(roomCode, room);

        const socket1 = io.sockets.sockets.get(player1.socketId);
        const socket2 = io.sockets.sockets.get(player2.socketId);
        if (socket1) socket1.join(roomCode);
        if (socket2) socket2.join(roomCode);

        matchmakingGames.set(roomCode, {
            player1Id: player1.socketId,
            player2Id: player2.socketId
        });

        room.handshakeTimer = setTimeout(() => {
            const current = rooms.get(roomCode);
            if (!current || current.matchmakingHandshakeDone || current.status === 'game-over') return;
            console.log('[matchmaking] Handshake timeout, closing room', roomCode);
            closeRoomAutomatically(roomCode, 'Суперник не підключився до гри');
            matchmakingGames.delete(roomCode);
        }, 2 * 60 * 1000);

        console.log('[matchmaking] Game created:', roomCode, 'Players:', player1.playerName, '(red)', 'vs', player2.playerName, '(blue)');

        const matchData = {
            roomCode,
            roomName: room.name,
            players: room.players,
            mapSeed: null
        };

        if (socket1) {
            socket1.emit('matchmaking-found', {
                ...matchData,
                yourColor: 'red',
                rejoinToken: room.rejoinTokens.get(player1.socketId),
                opponent: { name: player2.playerName, color: 'blue', avatar: player2.avatar }
            });
        }
        if (socket2) {
            socket2.emit('matchmaking-found', {
                ...matchData,
                yourColor: 'blue',
                rejoinToken: room.rejoinTokens.get(player2.socketId),
                opponent: { name: player1.playerName, color: 'red', avatar: player1.avatar }
            });
        }
    }

    return {
        matchmakingQueue,
        matchmakingGames,
        removeFromMatchmakingQueue,
        findActiveRoomForPlayer,
        createMatchmakingGame
    };
}

module.exports = { createMatchmakingService };
