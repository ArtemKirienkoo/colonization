function registerMatchmakingPlayerReadyHandler(socket, dependencies) {
    const { areAllMatchmakingPlayersReady, io, isRoomPlayer, rooms } = dependencies;

socket.on('matchmaking-player-ready', (data = {}) => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) return;
        const { roomCode } = data;
        const room = rooms.get(roomCode);
        if (!room || !room.isMatchmaking || room.gameStarted || !isRoomPlayer(room, socket.id)) return;

        // Mark player as ready
        if (!room.matchmakingReady) {
            room.matchmakingReady = new Set();
        }
        room.matchmakingReady.add(socket.id);
        const readyCount = room.players.filter(player => room.matchmakingReady.has(player.id)).length;

        console.log('[matchmaking] Player ready:', socket.id, 'Ready count:', readyCount, 'Total players:', room.players.length);

        // Notify other player that this player is ready
        socket.to(roomCode).emit('matchmaking-player-ready', {
            playerId: socket.id,
            readyCount,
            totalPlayers: room.players.length
        });

        // If all players are ready, tell the HOST it can start.
        // Умова `socket.id === room.host` тут була помилковою: 'matchmaking-can-start'
        // надсилався ЛИШЕ якщо останнім готовність підтвердив сам хазяїн. Якщо
        // хазяїн підтвердив першим — can-start не прилетів узагалі, і гра стартувала
        // лише через 15-секундний клієнтський fallback, що знову влучало в гонку
        // з фазою кубиків (друге "запізніле" вікно кубиків).
        if (areAllMatchmakingPlayersReady(room)) {
            io.to(room.host).emit('matchmaking-can-start', { roomCode });
        }
    });
}

module.exports = { registerMatchmakingPlayerReadyHandler };
