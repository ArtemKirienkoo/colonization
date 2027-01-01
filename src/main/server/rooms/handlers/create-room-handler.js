function registerCreateRoomHandler(socket, dependencies) {
    const { createRejoinToken, createRoomState, createServerTopology, generateServerMap, generateUniqueRoomCode, getRoomsList, io, isAllowedPlayerColor, isValidMaxPlayers, normalizeDisplayName, rooms } = dependencies;

socket.on('create-room', (data = {}) => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
            socket.emit('create-room-error', { message: 'Невірні параметри кімнати.' });
            return;
        }
        let { roomName, playerName, maxPlayers, color, avatar } = data;
        if (!isValidMaxPlayers(maxPlayers)) {
            socket.emit('create-room-error', { message: 'Кількість гравців має бути від 2 до 4.' });
            return;
        }
        if (color !== undefined && !isAllowedPlayerColor(color)) {
            socket.emit('create-room-error', { message: 'Невірний колір гравця.' });
            return;
        }
        roomName = normalizeDisplayName(roomName, 'Кімната', 40);
        playerName = normalizeDisplayName(playerName, 'Гравець', 32);

        // Обмеження на створення кімнат одним сокетом та загалом по інстансу,
        // щоб не можна було наштампувати тисячі кімнат (memory + rooms-list amplification).
        const maxOwnedRooms = parseInt(process.env.MAX_OWNED_ROOMS || '3', 10);
        const maxTotalRooms = parseInt(process.env.MAX_TOTAL_ROOMS || '200', 10);
        let ownedWaitingRooms = 0;
        for (const r of rooms.values()) {
            if (r.host === socket.id && r.status === 'waiting') ownedWaitingRooms++;
        }
        if (ownedWaitingRooms >= maxOwnedRooms) {
            socket.emit('create-room-error', { message: 'Забагато відкритих кімнат. Закрийте попередню кімнату.' });
            return;
        }
        if (rooms.size >= maxTotalRooms) {
            socket.emit('create-room-error', { message: 'Сервер тимчасово переповнений. Спробуйте пізніше.' });
            return;
        }

        const existingRoom = Array.from(rooms.values()).find(room =>
            !room.hasBot &&
            room.name.toLowerCase() === roomName.toLowerCase()
        );

        if (existingRoom) {
            socket.emit('create-room-error', {
                message: 'Кімната з такою назвою вже існує!'
            });
            return;
        }

        const withBot = data.withBot === true;
        const effectiveMaxPlayers = withBot ? 2 : maxPlayers;
        const roomCode = generateUniqueRoomCode(rooms);
        const defaultColors = ['red', 'blue', 'yellow', 'green'];
        const hostColor = color || defaultColors[0];

        const players = [{
            id: socket.id,
            name: playerName,
            isHost: true,
            color: hostColor,
            avatar: (Number.isInteger(avatar) && avatar >= 0 && avatar <= 19) ? avatar : 0
        }];

        let botPlayerId = null;
        if (withBot) {
            botPlayerId = 'bot_' + roomCode;
            const botColor = defaultColors.find(c => c !== hostColor) || 'blue';
            players.push({
                id: botPlayerId,
                name: (typeof data.botName === 'string' && data.botName.trim()) ? data.botName.trim().slice(0, 32) : 'ШІ-суперник',
                isHost: false,
                isBot: true,
                color: botColor,
                avatar: 1
            });
        }

        const room = createRoomState({
            code: roomCode,
            name: roomName,
            host: socket.id,
            maxPlayers: effectiveMaxPlayers,
            players,
            gameState: generateServerMap(),
            status: 'waiting'
        });
        room.topology = createServerTopology(room.gameState);
        room.rejoinTokens.set(socket.id, createRejoinToken());
        if (withBot) {
            room.hasBot = true;
            room.botPlayerId = botPlayerId;
        }

        rooms.set(roomCode, room);
        socket.join(roomCode);

        socket.emit('room-created', {
            roomCode,
            roomName: room.name,
            maxPlayers: room.maxPlayers,
            players: room.players,
            rejoinToken: room.rejoinTokens.get(socket.id)
        });

        if (!withBot) io.emit('rooms-list', getRoomsList());
    });
}

module.exports = { registerCreateRoomHandler };
