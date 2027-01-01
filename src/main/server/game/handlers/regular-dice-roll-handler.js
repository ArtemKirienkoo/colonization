function registerRegularDiceRollHandler(socket, dependencies) {
    const { checkVictory, crypto, io, rooms, syncBuildingsToRoom, syncResourcesToRoom } = dependencies;

socket.on('regular-dice-roll', (data = {}) => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) return;
        const { roomCode, playerId } = data;
        const room = rooms.get(roomCode);
        if (!room || room.status === 'game-over' || room.gamePhase !== 'regular-turn') return;
        
        // Лише реальний учасник кімнати і лише від свого імені
        if (playerId !== socket.id) return;
        if (!room.players.some(p => p.id === socket.id)) return;
        
        // Verify it's this player's turn
        const currentPlayerId = room.turnOrder[room.currentTurnIndex];
        if (currentPlayerId !== playerId) {
            socket.emit('action-error', { message: 'Зараз не ваш хід!' });
            return;
        }
        
        // Check if already rolled
        if (room.turnState.diceRolled) {
            socket.emit('action-error', { message: 'Ви вже кинули кубик!' });
            return;
        }
        
        // Сервер генерує випадкові кубики — клієнт не надсилає die1/die2
        const die1 = crypto.randomInt(1, 7);
        const die2 = crypto.randomInt(1, 7);
        const total = die1 + die2;
        
        // Mark that dice has been rolled
        room.turnState.diceRolled = true;
        room.turnState.actionsLocked = total !== 7;
        room.turnState.resourcePayoutPending = total !== 7;
        room.turnState.lastRoll = total;
        // При сумі 7 розбійник має бути переміщений (замість видобутку ресурсів),
        // тому сервер блокує дії, доки не надійде place-robber.
        room.turnState.robberMovePending = total === 7;
        
        // Broadcast dice result to ALL players (for resource collection)
        io.to(roomCode).emit('regular-dice-rolled', {
            playerId,
            total,
            die1,
            die2,
            canActNow: true // only the roller can act
        });
        
        // Resources are released only after the 3D dice animation has finished.
        // The server delay is the authority for multiplayer; the client also keeps
        // its existing final-animation guard for reconnects and fallback paths.
        setTimeout(() => {
            if (!rooms.has(roomCode) || rooms.get(roomCode) !== room) return;
            if (room.status === 'game-over' || room.turnState.lastRoll !== total) return;

            if (!room.playerResources) {
                room.playerResources = new Map();
            }
            for (const p of room.players) {
                if (!room.playerResources.has(p.id)) {
                    room.playerResources.set(p.id, { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 });
                }
            }

            const resourceGains = new Map();
            for (const p of room.players) resourceGains.set(p.id, {});
            const robberHexKey = room.robber?.hexKey || null;

            if (total !== 7) for (const [, building] of room.buildings) {
                if (building.type !== 'settlement' && building.type !== 'city') continue;
                const vertexKey = building.vertexKey || building.key;
                if (!vertexKey) continue;
                const vertexData = room.topology?.vertices?.get(vertexKey);
                if (!vertexData || !vertexData.hexes) continue;
                const multiplier = building.type === 'city' ? 2 : 1;

                for (const hex of vertexData.hexes) {
                    const hexKeyStr = hex.q + ',' + hex.r + ',' + hex.s;
                    const hexNumber = room.gameState?.numbers?.[hexKeyStr];
                    const hexResource = room.gameState?.resources?.[hexKeyStr];
                    if (hexNumber !== total || !hexResource || hexResource === 'desert') continue;
                    if (robberHexKey === hexKeyStr) continue;
                    if (resourceGains.has(building.playerId)) {
                        resourceGains.get(building.playerId)[hexResource] =
                            (resourceGains.get(building.playerId)[hexResource] || 0) + multiplier;
                    }
                }
            }

            const resourceUpdates = {};
            for (const [playerId, gains] of resourceGains) {
                const playerRes = room.playerResources.get(playerId);
                if (!playerRes) continue;
                let totalGained = 0;
                for (const [resource, count] of Object.entries(gains)) {
                    playerRes[resource] += count;
                    totalGained += count;
                }
                if (totalGained > 0) resourceUpdates[playerId] = { ...playerRes };
            }

            room.turnState.resourcePayoutPending = false;
            room.turnState.actionsLocked = false;

            for (const [pid, ownTotals] of Object.entries(resourceUpdates)) {
                io.to(pid).emit('collect-resources', {
                    diceTotal: total,
                    resourceUpdates: { [pid]: ownTotals },
                    robberHexKey
                });
            }

            if (typeof syncResourcesToRoom === 'function') {
                syncResourcesToRoom(roomCode, room);
            }
            checkVictory(roomCode, room);
            syncBuildingsToRoom(roomCode, room);
        }, 2200);
    });
}

module.exports = { registerRegularDiceRollHandler };
