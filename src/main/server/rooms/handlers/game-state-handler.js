function registerGameStateHandler(socket, dependencies) {
    const { clearDisconnectTimer, getBuildingsArray, getPublicVictoryPointsForRoom, isValidRoomCode, issueRejoinToken, remapPlayerIdEverywhere, resolveRejoinToken, rooms, syncDevCardsToSocket } = dependencies;

socket.on('request-game-state', (data = {}) => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) return;
        const { roomCode, rejoinToken } = data;
        if (!isValidRoomCode(roomCode)) return;
        console.log('[server] request-game-state', { roomCode, socketId: socket.id });
        const room = rooms.get(roomCode);
        if (!room) return;

        let player = room.players.find(p => p.id === socket.id);
        const previousId = player ? socket.id : resolveRejoinToken(room, rejoinToken);
        if (!player && previousId) {
            player = room.players.find(entry => entry.id === previousId);
            if (player) {
                remapPlayerIdEverywhere(room, previousId, socket.id);
                player = room.players.find(entry => entry.id === socket.id);
                clearDisconnectTimer(roomCode, previousId);
                socket.join(roomCode);
            }
        }
        if (!player) {
            console.warn('[server] request-game-state: invalid rejoin credential', { roomCode, socketId: socket.id });
            return;
        }
        issueRejoinToken(room, socket.id, socket);

        // If the previous game has ended, report the final result instead of
        // resume-game events (clients in the room lobby ignore this event)
        if (room.status === 'game-over') {
            socket.emit('game-over', {
                winnerId: room.winnerId,
                message: 'Game over',
                players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color }))
            });
            return;
        }

        // Send map and buildings always
        if (room.gameState) socket.emit('game-started', { mapSeed: room.gameState });
        if (room.buildings) {
            socket.emit('sync-buildings', { buildings: getBuildingsArray(room) });
        }
        
        // Send current robber state
        if (room.robber) {
            socket.emit('robber-synced', { robber: room.robber });
        }
        
        syncDevCardsToSocket(socket, room);

        // Ресурси и ПО (Issue #6): клієнт надсилає request-game-state ДВІЧІ при кожному
        // rejoin (одразу + через 2 с). Якщо resources-synced/vp-synced з rejoin-room
        // було втрачено (race, рання гілка return, перезапуск сокета) — повернення
        // лишалось з НУЛЬОВИМИ лічильниками («у гравця пропали всі ресурси»).
        // Повторюємо повний синк тут: події ідемпотентні (повна серверна правда).
        if (room.playerResources instanceof Map && room.playerResources.has(socket.id)) {
            // Приватно: лише ресурси запитувача, а не повна мапа всіх гравців.
            socket.emit('resources-synced', {
                resources: { [socket.id]: room.playerResources.get(socket.id) },
                source: 'request-game-state'
            });
        }
        if (room.playerVP instanceof Map && room.playerVP.size > 0) {
            socket.emit('vp-synced', {
                playerId: socket.id,
                vp: room.playerVP.get(socket.id) || 0,
                playerVP: getPublicVictoryPointsForRoom(room)
            });
        }

        if (room.gamePhase === 'dice-roll') {
            const diceRolls = Array.from(room.diceRolls.entries()).map(([playerId, total]) => ({ playerId, total }));
            const playersList = room.players.map(p => ({ id: p.id, name: p.name }));
            // Emit start-dice-phase (primary event)
            socket.emit('start-dice-phase', {
                players: playersList,
                diceRolls
            });
            // Also emit game-state-sync as a fallback (in case start-dice-phase was missed)
            socket.emit('game-state-sync', {
                gamePhase: room.gamePhase,
                players: playersList,
                diceRolls: diceRolls
            });
        } else if (room.gamePhase === 'initial-build') {
            const currentPlayerId = room.initialBuildOrder[room.currentInitialBuildIndex]?.playerId;
            socket.emit('game-state-sync', {
                gamePhase: room.gamePhase,
                currentPlayerId: currentPlayerId,
                initialBuildOrder: room.initialBuildOrder,
                currentIndex: room.currentInitialBuildIndex,
                // Список гравців для панелі черги ходів після rejoin (ніки/кольори)
                players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color, avatar: p.avatar })),
                buildings: getBuildingsArray(room)
            });

            if (currentPlayerId === socket.id) {
                socket.emit('initial-build-your-turn', {
                    playerId: socket.id,
                    order: room.initialBuildOrder
                });
            } else if (currentPlayerId) {
                const yourPosition = room.initialBuildOrder.findIndex(p => p.playerId === socket.id);
                socket.emit('initial-build-waiting', {
                    currentPlayerId: currentPlayerId,
                    yourPosition: yourPosition,
                    order: room.initialBuildOrder
                });
            }
        } else if (room.gamePhase === 'regular-turn') {
            const currentPlayerId = room.turnOrder[room.currentTurnIndex];
            socket.emit('game-state-sync', {
                gamePhase: room.gamePhase,
                currentTurnPlayerId: currentPlayerId,
                turnOrder: room.turnOrder,
                buildings: getBuildingsArray(room)
            });
            if (currentPlayerId === socket.id) {
                socket.emit('your-turn', {
                    playerId: currentPlayerId,
                    mustRollDice: !room.turnState.diceRolled
                });
            } else {
                socket.emit('waiting-for-turn', {
                    currentPlayerId: currentPlayerId,
                    yourPosition: room.turnOrder.indexOf(socket.id)
                });
            }
        }
    });
}

module.exports = { registerGameStateHandler };
