function registerMatchmakingQueueHandlers(socket, dependencies) {
    const { createMatchmakingGame, findActiveRoomForPlayer, matchmakingQueue, normalizeDisplayName, removeFromMatchmakingQueue, resolveRejoinToken, rooms } = dependencies;

socket.on('join-matchmaking', (data = {}) => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) return;
        let { playerName, avatar } = data;
        playerName = normalizeDisplayName(playerName, 'Гравець', 32);
        console.log('[matchmaking] Player joining queue:', socket.id, playerName);

        // Гравець уже сидить у незавершеній катці САМЕ ЦИМ сокетом (двійний
        // клік тощо) — не ставимо його у чергу, а повертаємо прямо у катку.
        // Активна кімната визначається лише за поточним socket ID або rejoin-токеном,
        // а не за ніком, який може повторюватися.
        const activeRoom = findActiveRoomForPlayer(socket.id);
        if (activeRoom) {
            const me = activeRoom.players.find(p => p.id === socket.id);
            console.log('[matchmaking] Player has an active room, returning:', activeRoom.code);
            socket.emit('active-room-found', {
                roomCode: activeRoom.code,
                isMatchmaking: !!activeRoom.isMatchmaking,
                isHost: activeRoom.host === socket.id || !!(me && me.isHost === true),
                color: (me && me.color) || null,
                gamePhase: activeRoom.gamePhase || null
            });
            return;
        }

        // Remove from queue if already there
        removeFromMatchmakingQueue(socket.id);

        // Add to queue
        matchmakingQueue.push({
            socketId: socket.id,
            playerName,
            avatar: (Number.isInteger(avatar) && avatar >= 0 && avatar <= 19) ? avatar : 0,
            joinedAt: Date.now()
        });

        console.log('[matchmaking] Queue size:', matchmakingQueue.length);

        // Notify player they're in queue
        socket.emit('matchmaking-queued', {
            message: 'Пошук противника...',
            queueSize: matchmakingQueue.length
        });

        // Try to find a match
        if (matchmakingQueue.length >= 2) {
            const player1 = matchmakingQueue.shift();
            const player2 = matchmakingQueue.shift();
            createMatchmakingGame(player1, player2);
        }
    });

socket.on('leave-matchmaking', () => {
        console.log('[matchmaking] Player leaving queue:', socket.id);
        removeFromMatchmakingQueue(socket.id);
        socket.emit('matchmaking-left', { message: 'Пошук скасовано' });
    });

socket.on('find-active-room', (data = {}) => {
        const rejoinToken = data && typeof data === 'object' && !Array.isArray(data)
            ? data.rejoinToken
            : null;
        let room = null;
        let player = null;
        for (const candidate of rooms.values()) {
            if (candidate.status === 'game-over' || (!candidate.gamePhase && !candidate.isMatchmaking)) continue;
            const playerId = resolveRejoinToken(candidate, rejoinToken);
            if (!playerId) continue;
            player = candidate.players.find(entry => entry.id === playerId);
            if (player) {
                room = candidate;
                break;
            }
        }
        if (room && player) {
            console.log('[matchmaking] Active room found using rejoin credential:', room.code);
            socket.emit('active-room-found', {
                roomCode: room.code,
                isMatchmaking: !!room.isMatchmaking,
                isHost: room.host === player.id || player.isHost === true,
                color: player.color || null,
                gamePhase: room.gamePhase || null
            });
        } else {
            socket.emit('no-active-room', {});
        }
    });
}

module.exports = { registerMatchmakingQueueHandlers };
