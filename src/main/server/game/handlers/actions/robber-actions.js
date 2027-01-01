// Обробники гілок game-action (оригінальні тіла гілок verbatim).

function handlePlaceRobberAction(ctx) {
    const { RESOURCE_TYPES, crypto, emitActionError, io, isPlayersRegularTurn, payload, room, roomCode, socket, syncDevCardsPrivately, syncResourcesToRoom, updateLargestArmy } = ctx;

{
            if (!payload || typeof payload.hexKey !== 'string' || !room.topology ||
                !room.topology.vertices || !room.gameState || !room.gameState.resources) {
                emitActionError(socket, room, 'Невірне місце для розбійника!');
                return;
            }

            const isKnightMove = !!(room.pendingKnightCards && room.pendingKnightCards.has(socket.id));
            const canMoveFromSeven = isPlayersRegularTurn(room, socket.id) &&
                room.turnState && room.turnState.robberMovePending;
            const resourcesOnBoard = room.gameState.resources;
            const targetResource = resourcesOnBoard[payload.hexKey];
            if ((!isKnightMove && !canMoveFromSeven) ||
                !Object.prototype.hasOwnProperty.call(resourcesOnBoard, payload.hexKey) ||
                payload.hexKey === room.robber?.hexKey ||
                (!isKnightMove && targetResource === 'desert') ||
                (isKnightMove && targetResource !== 'desert')) {
                emitActionError(socket, room, 'Розбійника зараз не можна розмістити тут!');
                return;
            }

            const adjacentBuildings = [];
            for (const [vertexKey, vertex] of room.topology.vertices) {
                if (!vertex || !Array.isArray(vertex.hexes)) continue;
                const touchesTarget = vertex.hexes.some(hex =>
                    hex && `${hex.q},${hex.r},${hex.s}` === payload.hexKey
                );
                if (!touchesTarget) continue;
                const building = room.buildings.get(vertexKey);
                if (building && (building.type === 'settlement' || building.type === 'city')) {
                    adjacentBuildings.push(building);
                }
            }

            if (!isKnightMove &&
                !adjacentBuildings.some(building => building.playerId !== socket.id)) {
                // Якщо на всій дошці немає жодного гекса з поселенням суперника —
                // дозволяємо будь-який не-пустельний гекс, бо інакше хід на «7»
                // неможливо завершити (тупік).
                const anyOpponentSettlements = [...room.buildings.values()].some(b =>
                    b.playerId !== socket.id && (b.type === 'settlement' || b.type === 'city'));
                if (anyOpponentSettlements) {
                    emitActionError(socket, room, 'Оберіть гекс із поселенням суперника!');
                    return;
                }
            }

            const robberPlayer = room.players.find(p => p.id === socket.id);
            room.robber = {
                hexKey: payload.hexKey,
                placedBy: socket.id,
                color: targetResource === 'desert'
                    ? 'purple'
                    : (robberPlayer?.color || 'purple')
            };

            if (isKnightMove) {
                room.pendingKnightCards.delete(socket.id);
                room.knightCards.set(socket.id, (room.knightCards.get(socket.id) || 0) + 1);
                updateLargestArmy(room, roomCode);
                syncDevCardsPrivately(room);
            } else {
                room.turnState.robberMovePending = false;
            }

            const victimIds = new Set(
                adjacentBuildings
                    .filter(building => building.playerId !== socket.id)
                    .map(building => building.playerId)
            );
            if (!room.playerResources) room.playerResources = new Map();
            if (!room.playerResources.has(socket.id)) {
                room.playerResources.set(socket.id, { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 });
            }
            const victimCandidates = [...victimIds];
            const victimId = victimCandidates.length
                ? victimCandidates[crypto.randomInt(victimCandidates.length)]
                : null;
            if (victimId) {
                if (!room.playerResources.has(victimId)) {
                    room.playerResources.set(victimId, { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 });
                }

                const fromResources = room.playerResources.get(victimId);
                const toResources = room.playerResources.get(socket.id);
                const totalResources = RESOURCE_TYPES.reduce((sum, type) => sum + (fromResources[type] || 0), 0);
                const availableResources = RESOURCE_TYPES.filter(type => fromResources[type] > 0);
                const stolenResource = availableResources.length
                    ? availableResources[crypto.randomInt(availableResources.length)]
                    : null;

                if (stolenResource) {
                    fromResources[stolenResource]--;
                    toResources[stolenResource]++;
                }
                // Приватне сповіщення лише двом учасникам крадіжки: тип вкраденого
                // ресурсу — прихована інформація для інших гравців.
                const stolenPayload = {
                    fromPlayerId: victimId,
                    toPlayerId: socket.id,
                    resource: stolenResource,
                    success: stolenResource !== null,
                    hasEnoughCards: true,
                    playerId: socket.id
                };
                io.to(socket.id).emit('resource-stolen', stolenPayload);
                io.to(victimId).emit('resource-stolen', stolenPayload);
            }

            io.to(roomCode).emit('game-state-update', {
                type: 'robber-placed',
                robber: room.robber,
                gameState: room.gameState
            });
            io.to(roomCode).emit('robber-synced', { robber: room.robber });
            syncResourcesToRoom(roomCode, room);
        }
}

function handleStealResourceAction(ctx) {
    const { emitActionError, room, socket } = ctx;

{
            emitActionError(socket, room, 'Крадіжка виконується лише сервером під час переміщення розбійника.');
        }
}

module.exports = { handlePlaceRobberAction, handleStealResourceAction };
