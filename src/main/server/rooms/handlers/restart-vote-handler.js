function registerRestartVoteHandler(socket, dependencies) {
    const { io, isRoomPlayer, resetRoomForRestart, rooms } = dependencies;

socket.on('restart-vote', (data = {}) => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) return;
        const { roomCode } = data;
        const room = rooms.get(roomCode);
        if (!room || !isRoomPlayer(room, socket.id)) return;
        
        // Check if game is over
        if (room.status !== 'game-over') return;
        
        // If restart is blocked (player left), don't accept votes
        if (room.restartBlocked) {
            socket.emit('action-error', { message: 'Рестарт заблоковано: гравець вийшов з гри' });
            return;
        }
        
        // Add player to restart ready set
        room.restartReady.add(socket.id);
        
        // Broadcast updated restart votes to all players
        io.to(roomCode).emit('restart-votes-updated', {
            readyCount: room.restartReady.size,
            totalPlayers: room.players.length,
            readyPlayers: Array.from(room.restartReady),
            players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color }))
        });
        
        // Check if all players voted to restart
        if (room.restartReady.size >= room.players.length) {
            // All players ready - restart the game
            resetRoomForRestart(roomCode, room);
        }
    });
}

module.exports = { registerRestartVoteHandler };
