function registerMatchmakingNewOpponentHandler(socket, dependencies) {
    const { clearAllDisconnectTimersForRoom, createMatchmakingGame, io, matchmakingGames, matchmakingQueue, removeFromMatchmakingQueue, rooms } = dependencies;

socket.on('matchmaking-new-opponent', (data = {}) => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) return;
        const { roomCode } = data;
        const room = rooms.get(roomCode);
        if (!room || !room.isMatchmaking || room.status !== 'game-over') return;

        const idx = room.players.findIndex(p => p.id === socket.id);
        if (idx === -1) return;
        const [leaver] = room.players.splice(idx, 1);
        socket.leave(roomCode);

        // Повідомляємо суперника, що гравець пішов шукати нового опонента
        if (room.players.length > 0) {
            io.to(roomCode).emit('matchmaking-opponent-left', {
                leftPlayerId: leaver.id,
                leftPlayerName: leaver.name || 'Гравець ' + leaver.id.slice(0, 4),
                players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color }))
            });
        } else {
            rooms.delete(roomCode);
            matchmakingGames.delete(roomCode);
            clearAllDisconnectTimersForRoom(roomCode);
        }

        // Знову в чергу пошуку (портрет/нік беремо з запису кімнати, а не з акаунта)
        removeFromMatchmakingQueue(socket.id);
        matchmakingQueue.push({
            socketId: socket.id,
            playerName: leaver.name || 'Гравець',
            avatar: (Number.isInteger(leaver.avatar) && leaver.avatar >= 0 && leaver.avatar <= 19) ? leaver.avatar : 0,
            joinedAt: Date.now()
        });
        console.log('[matchmaking] Player requeued for new opponent:', socket.id, leaver.name, 'Queue size:', matchmakingQueue.length);
        socket.emit('matchmaking-queued', { message: 'Пошук нового суперника...', queueSize: matchmakingQueue.length });

        // Спробувати одразу зіставити з кимось, хто вже очікує
        if (matchmakingQueue.length >= 2) {
            const p1 = matchmakingQueue.shift();
            const p2 = matchmakingQueue.shift();
            createMatchmakingGame(p1, p2);
        }
    });
}

module.exports = { registerMatchmakingNewOpponentHandler };
