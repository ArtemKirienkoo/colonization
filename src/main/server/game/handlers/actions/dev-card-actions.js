// Обробники гілок game-action (оригінальні тіла гілок verbatim).

function handleActivateKnightAction(ctx) {
    const { emitActionError, io, payload, requireCurrentTurnAfterRoll, room, roomCode, socket, syncDevCardsPrivately } = ctx;

{
            if (!requireCurrentTurnAfterRoll()) return;
            const playerHand = room.devCardHands.get(socket.id) || [];
            const knightCard = playerHand.find(c =>
                c.type === 'knight' && !c.used && (!payload?.cardId || c.id === payload.cardId)
            );
            const robberHexKey = room.robber && room.robber.hexKey;
            const robberOnOwnTerritory = robberHexKey && Array.from(room.buildings.entries()).some(([key, building]) => {
                if (building.playerId !== socket.id ||
                    (building.type !== 'settlement' && building.type !== 'city')) return false;
                const vertex = room.topology?.vertices?.get(key);
                return vertex && Array.isArray(vertex.hexes) &&
                    vertex.hexes.some(hex => hex && `${hex.q},${hex.r},${hex.s}` === robberHexKey);
            });
            if (!knightCard || !robberOnOwnTerritory) {
                emitActionError(socket, room, 'Немає доступної карти лицаря або розбійник не на вашій території!');
                return;
            }
            knightCard.used = true;
            if (!room.pendingKnightCards) room.pendingKnightCards = new Map();
            room.pendingKnightCards.set(socket.id, knightCard);
            io.to(roomCode).emit('game-state-update', {
                type: 'knight-activated',
                playerId: socket.id,
                cardId: knightCard.id,
                gameState: room.gameState
            });
            io.to(roomCode).emit('knight-activated', { playerId: socket.id, cardId: knightCard.id });
            syncDevCardsPrivately(room);
        }
}

function handleActivateRoadsAction(ctx) {
    const { emitActionError, io, payload, requireCurrentTurnAfterRoll, room, roomCode, socket, syncDevCardsPrivately } = ctx;

{
            if (!requireCurrentTurnAfterRoll()) return;
            if (room.turnState.roadsCardUsed) {
                emitActionError(socket, room, 'Карту доріг уже використано цього ходу!');
                return;
            }
            const playerHand = room.devCardHands.get(socket.id) || [];
            const roadsCard = playerHand.find(c =>
                c.type === 'roads' && !c.used && (!payload?.cardId || c.id === payload.cardId)
            );
            const roadCount = Array.from(room.buildings.values()).filter(b =>
                b.playerId === socket.id && b.type === 'road'
            ).length;
            if (!roadsCard || roadCount > 13) {
                emitActionError(socket, room, 'Немає доступної карти або місця для двох доріг!');
                return;
            }
            roadsCard.used = true;
            room.turnState.roadsCardUsed = true;
            if (!room.freeRoads) room.freeRoads = new Map();
            room.freeRoads.set(socket.id, 2);
            io.to(roomCode).emit('game-state-update', {
                type: 'roads-activated',
                playerId: socket.id,
                cardId: roadsCard.id,
                gameState: room.gameState
            });
            io.to(roomCode).emit('roads-activated', { playerId: socket.id, cardId: roadsCard.id });
            syncDevCardsPrivately(room);
        }
}

function handleActivatePlentyAction(ctx) {
    const { RESOURCE_TYPES, emitActionError, io, payload, requireCurrentTurnAfterRoll, room, roomCode, socket, syncDevCardsPrivately, syncResourcesToRoom } = ctx;

{
            if (!requireCurrentTurnAfterRoll()) return;
            const selectedResources = payload && payload.resources;
            if (!Array.isArray(selectedResources) || selectedResources.length !== 2 ||
                selectedResources.some(resource => !RESOURCE_TYPES.includes(resource))) {
                emitActionError(socket, room, 'Для року достатку потрібно вибрати рівно два ресурси!');
                return;
            }
            const playerHand = room.devCardHands.get(socket.id) || [];
            const plentyCard = playerHand.find(c => c.type === 'plenty' && !c.used);
            if (!plentyCard) {
                emitActionError(socket, room, 'Немає невикористаної карти року достатку!');
                return;
            }
            if (!room.playerResources) room.playerResources = new Map();
            const playerRes = room.playerResources.get(socket.id) ||
                { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 };
            plentyCard.used = true;
            for (const resource of selectedResources) playerRes[resource]++;
            room.playerResources.set(socket.id, playerRes);
            syncResourcesToRoom(roomCode, room);
            io.to(roomCode).emit('game-state-update', {
                type: 'plenty-activated',
                playerId: socket.id,
                gameState: room.gameState
            });
            io.to(roomCode).emit('plenty-activated', { playerId: socket.id });
            syncDevCardsPrivately(room);
        }
}

function handleCancelDevCardAction(ctx) {
{
            // A card is committed only together with its server-side effect;
            // client cancellation before activation must not roll back prior use.
        }
}

module.exports = { handleActivateKnightAction, handleActivateRoadsAction, handleActivatePlentyAction, handleCancelDevCardAction };
