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
        room.turnState.actionsLocked = false;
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
        
        // ===== SERVER-SIDE RESOURCE COLLECTION =====
        // Initialize player resources if needed
        if (!room.playerResources) {
            room.playerResources = new Map();
        }
        for (const p of room.players) {
            if (!room.playerResources.has(p.id)) {
                room.playerResources.set(p.id, { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 });
            }
        }
        
        // Collect resources for each player based on their buildings
        const resourceGains = new Map(); // playerId -> {resource: count}
        for (const p of room.players) {
            resourceGains.set(p.id, {});
        }
        
        // Get robber hex key
        const robberHexKey = room.robber?.hexKey || null;
        
        // A roll of seven moves the robber instead of producing resources.
        if (total !== 7) for (const [buildingKey, building] of room.buildings) {
            if (building.type !== 'settlement' && building.type !== 'city') continue;
            
            const vertexKey = building.vertexKey || building.key;
            if (!vertexKey) continue;
            
            // Find adjacent hexes for this vertex
            const vertexData = room.topology?.vertices?.get(vertexKey);
            if (!vertexData || !vertexData.hexes) continue;
            
            const multiplier = building.type === 'city' ? 2 : 1;
            
            // Check each adjacent hex
            for (const hex of vertexData.hexes) {
                const hexKeyStr = hex.q + ',' + hex.r + ',' + hex.s;
                const hexNumber = room.gameState?.numbers?.[hexKeyStr];
                const hexResource = room.gameState?.resources?.[hexKeyStr];
                
                // Skip if number doesn't match dice total
                if (hexNumber !== total) continue;
                
                // Skip desert
                if (!hexResource || hexResource === 'desert') continue;
                
                // Check if robber is on this hex
                if (robberHexKey !== hexKeyStr) {
                    // Normal resource collection
                    const playerId = building.playerId;
                    if (resourceGains.has(playerId)) {
                        resourceGains.get(playerId)[hexResource] = (resourceGains.get(playerId)[hexResource] || 0) + multiplier;
                    }
                }
            }
        }
        
        // Apply resource gains to player resources
        const resourceUpdates = {};
        for (const [playerId, gains] of resourceGains) {
            const playerRes = room.playerResources.get(playerId);
            if (!playerRes) continue;
            
            let totalGained = 0;
            for (const [resource, count] of Object.entries(gains)) {
                playerRes[resource] += count;
                totalGained += count;
            }
            
            if (totalGained > 0) {
                resourceUpdates[playerId] = { ...playerRes };
            }
        }
        
        // Приватна доставка collect-resources: кожен гравець отримує лише власні
        // нові totals (клієнт усе одно застосовує лише запис під своїм playerId).
        for (const [pid, ownTotals] of Object.entries(resourceUpdates)) {
            io.to(pid).emit('collect-resources', {
                diceTotal: total,
                resourceUpdates: { [pid]: ownTotals },
                robberHexKey: robberHexKey
            });
        }

        // Авторитетний приватний синк ресурсів після виробництва: кожен отримує
        // лише власну руку (лікує десинк і не розкриває чужі ресурси).
        if (typeof syncResourcesToRoom === 'function') {
            syncResourcesToRoom(roomCode, room);
        }
        
        // Check for victory (player reached 10 VP) after resource collection
        checkVictory(roomCode, room);
        
        // Sync buildings after dice roll (in case robber moved, etc.)
        syncBuildingsToRoom(roomCode, room);
    });
}

module.exports = { registerRegularDiceRollHandler };
