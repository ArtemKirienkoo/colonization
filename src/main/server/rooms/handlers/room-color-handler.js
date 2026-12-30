function registerRoomColorHandler(socket, dependencies) {
    const { io, isAllowedPlayerColor, isRoomPlayer, isValidRoomCode, rooms } = dependencies;

socket.on('change-color', (data = {}) => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) return;
        const { roomCode, playerId, color } = data;
        if (!isValidRoomCode(roomCode) || playerId !== socket.id || !isAllowedPlayerColor(color)) {
            socket.emit('color-change-failed', {
                playerId: socket.id,
                color,
                message: 'Невірний гравець або колір'
            });
            return;
        }
        const room = rooms.get(roomCode);
        if (!room || !isRoomPlayer(room, socket.id) || room.status === 'in-game') return;

        const player = room.players.find(p => p.id === socket.id);
        if (!player) return;

        const usedColors = new Set(room.players.filter(p => p.id !== socket.id).map(p => p.color).filter(c => c));
        if (usedColors.has(color)) {
            socket.emit('color-change-failed', { playerId: socket.id, color, message: 'Цей колір вже зайнятий' });
            return;
        }

        player.color = color;

        io.to(roomCode).emit('color-changed', {
            playerId: socket.id,
            color,
            players: room.players
        });
    });
}

module.exports = { registerRoomColorHandler };
