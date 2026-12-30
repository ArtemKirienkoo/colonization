function registerJoinRoomHandler(socket, dependencies) {
    const { createRejoinToken, getRoomsList, io, isAllowedPlayerColor, isValidRoomCode, normalizeDisplayName, rooms } = dependencies;

socket.on('join-room', (data = {}) => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
            socket.emit('join-error', { message: 'Невірні параметри приєднання.' });
            return;
        }
        let { roomCode, playerName, color, avatar } = data;
        roomCode = typeof roomCode === 'string' ? roomCode.trim().toUpperCase() : '';
        if (!isValidRoomCode(roomCode)) {
            socket.emit('join-error', { message: 'Невірний код кімнати.' });
            return;
        }
        playerName = normalizeDisplayName(playerName, 'Гравець', 32);
        const room = rooms.get(roomCode);

        if (!room) {
            socket.emit('join-error', { message: 'Кімната не знайдена' });
            return;
        }

        if (room.status === 'in-game') {
            socket.emit('join-error', { message: 'Гра вже розпочата! Не можна приєднатися.' });
            return;
        }

        if (room.players.length >= room.maxPlayers) {
            socket.emit('join-error', { message: 'Кімната заповнена' });
            return;
        }

        const defaultColors = ['red', 'blue', 'yellow', 'green'];
        const usedColors = new Set(room.players.map(p => p.color).filter(c => c));

        let assignedColor = isAllowedPlayerColor(color) ? color : null;
        if (!assignedColor || usedColors.has(assignedColor)) {
            assignedColor = defaultColors.find(c => !usedColors.has(c)) || defaultColors[room.players.length];
        }

        room.players.push({
            id: socket.id,
            name: playerName,
            isHost: false,
            color: assignedColor,
            avatar: (Number.isInteger(avatar) && avatar >= 0 && avatar <= 19) ? avatar : 0
        });
        if (!(room.rejoinTokens instanceof Map)) room.rejoinTokens = new Map();
        room.rejoinTokens.set(socket.id, createRejoinToken());

        socket.join(roomCode);

        io.to(roomCode).emit('player-joined', {
            player: { id: socket.id, name: playerName || 'Гравець', color: assignedColor },
            players: room.players
        });

        socket.emit('room-joined', {
            roomCode,
            roomName: room.name,
            players: room.players,
            rejoinToken: room.rejoinTokens.get(socket.id)
        });

        io.emit('rooms-list', getRoomsList());
    });
}

module.exports = { registerJoinRoomHandler };
