function makeCheckVictory(dependencies) {
    const { computeVictoryPointsServer, getPublicVictoryPointsForRoom, io } = dependencies;
    return (function checkVictory(roomCode, room) {
    if (room.status === 'game-over') return;
    if (!room.playerVP) room.playerVP = new Map();
    for (const p of room.players) {
        room.playerVP.set(p.id, computeVictoryPointsServer(room, p.id));
    }

    const publicVP = getPublicVictoryPointsForRoom(room);
    for (const p of room.players) {
        io.to(p.id).emit('vp-synced', {
            playerId: p.id,
            vp: room.playerVP.get(p.id) || 0,
            playerVP: publicVP
        });
    }

    for (const p of room.players) {
        if ((room.playerVP.get(p.id) || 0) >= 10) {
            // Player has reached 10 VP and wins the game
            room.winnerId = p.id;
            room.status = 'game-over';
            
            // Broadcast victory to all players in the room
            io.to(roomCode).emit('game-over', {
                winnerId: p.id,
                message: `Гравець ${p.name} переміг!`,
                players: room.players.map(pl => ({ id: pl.id, name: pl.name, color: pl.color }))
            });
            
            // Stop the game - no more turns
            return;
        }
    }
});
}

function createVictoryService(dependencies) {
    return {
        checkVictory: makeCheckVictory(dependencies)
    };
}

module.exports = { createVictoryService };
