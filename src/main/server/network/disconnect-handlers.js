// Обробники disconnect: спочатку presence/rateLimit очищення, потім кімнатна логіка.

function registerPresenceDisconnectHandler(socket, dependencies) {
    const { presenceBySocket, rateLimitData, socketsByPlayer } = dependencies;

socket.on('disconnect', (reason) => {
            if (rateLimitData) rateLimitData.delete(socket.id);
            console.log('Player disconnected:', socket.id, 'Reason:', reason);
            const pidInfo = presenceBySocket.get(socket.id);
            if (pidInfo) {
                presenceBySocket.delete(socket.id);
                const set = socketsByPlayer.get(pidInfo.playerId);
                if (set) {
                    set.delete(socket.id);
                    if (!set.size) socketsByPlayer.delete(pidInfo.playerId);
                }
            }
        });
}

function registerRoomDisconnectHandler(socket, dependencies) {
    const { DISCONNECT_GRACE_MS, clearAllDisconnectTimersForRoom, getRoomsList, io, removeFromMatchmakingQueue, rooms, scheduleDisconnectTimeout } = dependencies;

socket.on('disconnect', () => {
            console.log('Player disconnected:', socket.id);

            // Remove from matchmaking queue if waiting
            removeFromMatchmakingQueue(socket.id);

            // Remove player from rooms
            rooms.forEach((room, code) => {
                const playerIndex = room.players.findIndex(p => p.id === socket.id);
                if (playerIndex === -1) return;
                const player = room.players[playerIndex];

                // МАТЧМЕЙКІНГ: ігноруємо дисконект під час handshake
                if (room.isMatchmaking && !room.matchmakingHandshakeDone) {
                    console.log('[server] Matchmaking: ignoring disconnect during handshake', { roomCode: code, socketId: socket.id });
                    return;
                }

                const inNavigationGrace = !!(room.navigationGraceUntil && Date.now() < room.navigationGraceUntil);

                // If host disconnects
                if (room.host === socket.id) {
                    if (room.gamePhase) {
                        const hostAlreadyMarked = !!player.disconnected;
                        player.disconnected = true;
                        if (!hostAlreadyMarked && !inNavigationGrace) {
                            socket.to(code).emit('host-disconnected', {
                                playerId: socket.id,
                                playerName: player.name,
                                message: 'Гравець тимчасово відключився. Якщо не повернеться за 1 хвилину — його буде замінено ботом.',
                                graceSeconds: Math.round(DISCONNECT_GRACE_MS / 1000)
                            });
                        }
                        scheduleDisconnectTimeout(room, player, socket.id);
                    } else {
                        // Гра не почалась — закриваємо кімнату одразу
                        io.to(code).emit('room-closed', {
                            message: 'Гравець вийшов з кімнати'
                        });
                        rooms.delete(code);
                        clearAllDisconnectTimersForRoom(code);
                    }

                    // If the game is over and the HOST leaves, block restart
                    if (room.gamePhase && room.status === 'game-over') {
                        room.restartBlocked = true;
                        io.to(code).emit('game-over-blocked', {
                            leftPlayerId: socket.id,
                            readyPlayers: Array.from(room.restartReady || []),
                            players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color }))
                        });
                    }
                    return;
                }

                if (!room.gamePhase) {
                    // Гра ще не почалась — прибираємо гравця з кімнати одразу
                    room.players.splice(playerIndex, 1);
                    if (room.players.length === 0) {
                        rooms.delete(code);
                        clearAllDisconnectTimersForRoom(code);
                        return;
                    }
                    io.to(code).emit('player-left', {
                        playerId: socket.id,
                        players: room.players
                    });
                } else {
                    // Гра почалась — даємо гравцю 1 хвилину, щоб повернутися
                    const wasAlreadyMarked = !!player.disconnected;
                    player.disconnected = true;
                    if (!wasAlreadyMarked && !inNavigationGrace) {
                        socket.to(code).emit('player-disconnected', {
                            playerId: socket.id,
                            playerName: player.name,
                            graceSeconds: Math.round(DISCONNECT_GRACE_MS / 1000)
                        });
                    }
                    scheduleDisconnectTimeout(room, player, socket.id);

                    // If the game is over and a player disconnects, block restart
                    if (room.status === 'game-over') {
                        room.restartBlocked = true;
                        const leftPlayerName = player.name || 'Гравець ' + socket.id.slice(0, 4);
                        io.to(code).emit('game-over-blocked', {
                            message: 'Гравець ' + leftPlayerName + ' відключився. Рестарт неможливий.',
                            leftPlayerId: socket.id,
                            leftPlayerName: leftPlayerName,
                            readyPlayers: Array.from(room.restartReady || []),
                            players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color }))
                        });
                    }
                }
            });

            // Update room list
            io.emit('rooms-list', getRoomsList());
        });
}

module.exports = { registerPresenceDisconnectHandler, registerRoomDisconnectHandler };
