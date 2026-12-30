function registerLeaveRoomHandler(socket, dependencies) {
    const { DISCONNECT_GRACE_MS, clearAllDisconnectTimersForRoom, getRoomsList, io, rooms, scheduleDisconnectTimeout } = dependencies;

socket.on('leave-room', (data = {}) => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) return;
        const { roomCode } = data;
        const room = rooms.get(roomCode);
        if (room) {
            const playerIndex = room.players.findIndex(p => p.id === socket.id);
            if (playerIndex !== -1) {
                const wasHost = room.host === socket.id;
                const gameInProgress = !!room.gamePhase && room.status !== 'game-over';

                // Хозяїн вийшов з кімнати ДО початку гри (лобі) — кімната зникає автоматично.
                // У матчмейкінгу ПІД ЧАС катки хозяїн рівноцінний звичайному гравцю:
                // у нього є 1 хвилина на повернення, а таймер у суперника запускається
                // ЗРАЗУ (а не після якоїсь дії або миттєвого закриття кімнати).
                if (wasHost && !(room.isMatchmaking && gameInProgress)) {
                    io.to(roomCode).emit('room-closed', {
                        message: 'Хозяїн вийшов з кімнати'
                    });
                    rooms.delete(roomCode);
                    clearAllDisconnectTimersForRoom(roomCode);
                } else if (gameInProgress) {
                    // Гра триває: гравець, що вийшов, має 1 хвилину, щоб повернутися
                    // через rejoin-room. Якщо не повернеться — катку буде завершено
                    // автоматично (кімната закриється).
                    const leaver = room.players[playerIndex];
                    leaver.disconnected = true;
                    io.to(roomCode).emit('player-disconnected', {
                        playerId: socket.id,
                        playerName: leaver.name,
                        graceSeconds: Math.round(DISCONNECT_GRACE_MS / 1000)
                    });
                    scheduleDisconnectTimeout(room, leaver, socket.id);
                } else {
                    const leftPlayerName = (room.players[playerIndex] && room.players[playerIndex].name) || 'Гравець ' + socket.id.slice(0, 4);
                    room.players.splice(playerIndex, 1);

                    // If a player leaves during the restart voting phase (game over),
                    // remove them from the ready set so the vote count stays correct.
                    if (room.restartReady && room.restartReady.has(socket.id)) {
                        room.restartReady.delete(socket.id);
                    }

                    io.to(roomCode).emit('player-left', {
                        playerId: socket.id,
                        players: room.players
                    });

                    // If the game is over and a player left, block restart and notify all players
                    if (room.status === 'game-over' && room.players.length > 0) {
                        room.restartBlocked = true;

                        io.to(roomCode).emit('game-over-blocked', {
                            message: 'Гравець ' + leftPlayerName + ' вийшов з гри. Рестарт неможливий.',
                            leftPlayerId: socket.id,
                            leftPlayerName: leftPlayerName,
                            readyPlayers: Array.from(room.restartReady || []),
                            players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color }))
                        });
                    }

                    // If room is empty, delete it
                    if (room.players.length === 0) {
                        rooms.delete(roomCode);
                        clearAllDisconnectTimersForRoom(roomCode);
                    }
                }

                // Update room list
                io.emit('rooms-list', getRoomsList());
            }
        }
    });
}

module.exports = { registerLeaveRoomHandler };
