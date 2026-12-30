function registerMatchmakingExitHandler(socket, dependencies) {
    const { clearAllDisconnectTimersForRoom, getRoomsList, io, matchmakingGames, rooms } = dependencies;

socket.on('matchmaking-exit', (data = {}) => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) return;
        const { roomCode } = data;
        const room = rooms.get(roomCode);
        if (!room || !room.isMatchmaking || room.status !== 'game-over') return;

        const idx = room.players.findIndex(p => p.id === socket.id);
        if (idx === -1) return;
        const [leaver] = room.players.splice(idx, 1);
        socket.leave(roomCode);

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
        io.emit('rooms-list', getRoomsList());
    });
}

module.exports = { registerMatchmakingExitHandler };
