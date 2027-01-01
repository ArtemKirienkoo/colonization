function registerSyncBuildHandler(socket, dependencies) {
    const { canPlaceSettlementServer, checkVictory, emitActionError, getBuildingsArray, io, isEdgeConnectedServer, isVertexConnectedServer, rooms, syncBuildingsToRoom, syncResourcesToRoom, updateLongestRoad } = dependencies;

socket.on('sync-build', (payload = {}) => {
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return;
        const { roomCode, type, data } = payload;
        const room = rooms.get(roomCode);
        if (!room || room.status === 'game-over') return;
        
        const player = room.players.find(p => p.id === socket.id);
        if (!player) return;
        const rejectBuild = message => {
            emitActionError(socket, room, message);
            socket.emit('sync-buildings', { buildings: getBuildingsArray(room) });
        };
        if (!data || !['road', 'settlement', 'city'].includes(type)) {
            rejectBuild('Невірна дія будівництва!');
            return;
        }

        const key = type === 'road' ? data.edgeKey : data.vertexKey;
        if (typeof key !== 'string' || !key) {
            rejectBuild('Невірне місце будівництва!');
            return;
        }
        if (!room.topology ||
            (type === 'road' && !room.topology.edges.has(key)) ||
            (type !== 'road' && !room.topology.vertices.has(key))) {
            rejectBuild('Сервер не має перевіреної топології поля.');
            return;
        }
        if (room.gamePhase === 'initial-build' && type === 'city') {
            rejectBuild('Під час початкового будівництва міста не будуються.');
            return;
        }
        
        // VALIDATION: будівництво можливе лише у фазах initial-build/regular-turn.
        // У фазі dice-roll (зокрема, поки чекаємо карту від хозяїна — гейт переходу
        // в initial-build) будувати заборонено, інакше такі будівлі стер би пізній
        // matchmaking-start-game.
        if (room.gamePhase !== 'initial-build' && room.gamePhase !== 'regular-turn') {
            rejectBuild('Спочатку киньте кубики!');
            return;
        }

        // VALIDATION: For cities, check if it's the player's own settlement first
        if (type === 'city') {
            const existing = room.buildings.get(key);
            if (!existing || existing.playerId !== socket.id || existing.type !== 'settlement') {
                rejectBuild('Не можна покращити це місто!');
                return;
            }
        }
        // VALIDATION: Check if building spot is already taken (for non-city buildings)
        else if (room.buildings.has(key)) {
            rejectBuild('Це місце вже зайняте!');
            return;
        }
        
        // VALIDATION: During initial build, only current builder can place
        if (room.gamePhase === 'initial-build') {
            const currentBuilderId = room.initialBuildOrder[room.currentInitialBuildIndex]?.playerId;
            if (currentBuilderId !== socket.id) {
                rejectBuild('Зараз не ваш хід!');
                return;
            }
        }
        // VALIDATION: During regular turn phase, check if it's this player's turn
        if (room.gamePhase === 'regular-turn') {
            const currentPlayerId = room.turnOrder[room.currentTurnIndex];
            if (currentPlayerId !== socket.id) {
                rejectBuild('Зараз не ваш хід!');
                return;
            }
        }
        
        // Check if dice has been rolled (only during regular turn, not initial-build)
        if (room.gamePhase === 'regular-turn' && room.turnState &&
            (room.turnState.actionsLocked || room.turnState.robberMovePending ||
                (room.pendingKnightCards && room.pendingKnightCards.has(socket.id)))) {
            rejectBuild('Спочатку киньте кубики!');
            return;
        }
        
        // VALIDATION: During initial build, check limits
        if (room.gamePhase === 'initial-build') {
            const progress = room.initialBuildProgress.get(socket.id) || { settlements: 0, roads: 0 };
            if (type === 'settlement' && progress.settlements >= 1) {
                rejectBuild('Ви вже побудували 1 поселення під час початкового будівництва!');
                return;
            }
            if (type === 'road' && progress.roads >= 2) {
                rejectBuild('Ви вже побудували 2 дороги під час початкового будівництва!');
                return;
            }
        }
        
        // SERVER-SIDE VALIDATION: Check topology rules
        if (room.topology) {
            if (type === 'road') {
                if (!room.topology.edges.has(key)) {
                    rejectBuild('Невірне місце для дороги!');
                    return;
                }
                const progress = room.initialBuildProgress.get(socket.id) || { settlements: 0, roads: 0 };
                if (room.gamePhase === 'initial-build' && progress.settlements < 1) {
                    rejectBuild('Спочатку побудуйте початкове поселення!');
                    return;
                }
                if (!isEdgeConnectedServer(key, socket.id, room)) {
                    rejectBuild('Дорога не з\'єднана з вашою мережею!');
                    return;
                }
            } else if (type === 'settlement') {
                if (!room.topology.vertices.has(key)) {
                    rejectBuild('Невірне місце для поселення!');
                    return;
                }
                // Don't build if too close to other settlements
                try {
                    if (!canPlaceSettlementServer(key, socket.id, room)) {
                        rejectBuild('Не можна будувати поселення тут (відстань або чужі дороги)!');
                        return;
                    }
                    if (room.gamePhase === 'regular-turn' &&
                        !isVertexConnectedServer(key, socket.id, room)) {
                        rejectBuild('Поселення має бути з\'єднане з вашою дорогою!');
                        return;
                    }
                } catch (e) {
                    console.error('Помилка у canPlaceSettlementServer:', e);
                    rejectBuild('Помилка перевірки поселення!');
                    return;
                }
            } else if (type === 'city') {
                if (!room.topology.vertices.has(key)) {
                    rejectBuild('Невірне місце для міста!');
                    return;
                }
                // City can only be built on own settlement
                const existing = room.buildings.get(key);
                if (!existing || existing.playerId !== socket.id || existing.type !== 'settlement') {
                    rejectBuild('Не можна покращити це місто!');
                    return;
                }
            }
        }

        const pieceCounts = { road: 0, settlement: 0, city: 0 };
        for (const building of room.buildings.values()) {
            if (building.playerId === socket.id && pieceCounts[building.type] !== undefined) {
                pieceCounts[building.type]++;
            }
        }
        if ((type === 'road' && pieceCounts.road >= 15) ||
            (type === 'settlement' && pieceCounts.settlement >= 5) ||
            (type === 'city' && pieceCounts.city >= 4)) {
            rejectBuild('Немає вільних фігур для будівництва!');
            return;
        }
        
        // ===== СЕРВЕР СПИСУЄ РЕСУРСИ ЗА БУДІВНИЦТВО (авторитетно) =====
        // Клієнт більше не може просто не списати реси чи надісати хибну кількість.
        const BUILD_COSTS = {
            road: { wood: 1, brick: 1 },
            settlement: { wood: 1, brick: 1, geese: 1, water: 1 },
            city: { stone: 3, water: 2 }
        };
        const isInitialPlacement = room.gamePhase === 'initial-build';
        if (!room.freeRoads) room.freeRoads = new Map();
        const playerFreeRoads = room.freeRoads && room.freeRoads.get(socket.id) || 0;
        const isFreeRoad = type === 'road' && playerFreeRoads > 0;
        const cost = BUILD_COSTS[type];
        if (cost && !isInitialPlacement && !isFreeRoad) {
            if (!room.playerResources) room.playerResources = new Map();
            let playerRes = room.playerResources.get(socket.id);
            if (!playerRes) {
                playerRes = { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 };
                room.playerResources.set(socket.id, playerRes);
            }
            // Перевіряємо чи вистачає ресурсів
            for (const [res, amount] of Object.entries(cost)) {
                if ((playerRes[res] || 0) < amount) {
                    rejectBuild('Недостатньо ресурсів для будівництва!');
                    return;
                }
            }
            // Списуємо ресурси
            for (const [res, amount] of Object.entries(cost)) {
                playerRes[res] -= amount;
            }
            room.playerResources.set(socket.id, playerRes);
            // Розсилаємо оновлені реси всім (авторитетний стан)
            syncResourcesToRoom(roomCode, room);
        }

        // Store and broadcast only server-validated building fields.
        const building = {
            playerId: socket.id,
            color: player.color,
            type
        };
        if (type === 'road') building.edgeKey = key;
        else building.vertexKey = key;
        room.buildings.set(key, building);
        if (isFreeRoad) {
            room.freeRoads.set(socket.id, playerFreeRoads - 1);
        }

        // Update initial build progress
        if (room.gamePhase === 'initial-build') {
            const progress = room.initialBuildProgress.get(socket.id) || { settlements: 0, roads: 0 };
            if (type === 'settlement') progress.settlements++;
            if (type === 'road') progress.roads++;
            room.initialBuildProgress.set(socket.id, progress);
        }
        
        // Broadcast to all players in room (including sender for confirmation)
        io.to(roomCode).emit('building-synced', {
            type,
            data: {
                playerId: socket.id,
                color: player.color,
                ...(type === 'road' ? { edgeKey: key } : { vertexKey: key })
            },
            buildings: getBuildingsArray(room)
        });
        
        // Also sync buildings to ALL players so everyone sees the update
        syncBuildingsToRoom(roomCode, room);
        
        // Recompute the longest road medal (with escalation) whenever ANY building is placed,
        // because a new settlement/city can break the holder's longest road.
        // Например: if the holder builds a settlement in the middle of their longest road,
        // the road segments get split and the medal must be recalculated.
        updateLongestRoad(room, roomCode);

        // Check for victory after any building is placed (e.g. building a city to reach 10 VP)
        checkVictory(roomCode, room);
    });
}

module.exports = { registerSyncBuildHandler };
