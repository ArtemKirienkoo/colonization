// Обробники гілок game-action (оригінальні тіла гілок verbatim).

function handleMonopolyAction(ctx) {
    const { RESOURCE_TYPES, emitActionError, io, payload, requireCurrentTurnAfterRoll, room, roomCode, socket, syncDevCardsPrivately, syncResourcesToRoom } = ctx;

{
            if (!requireCurrentTurnAfterRoll()) return;
            const resource = payload && payload.resource;
            if (!RESOURCE_TYPES.includes(resource)) {
                emitActionError(socket, room, 'Невірний тип ресурсу!');
                return;
            }
            const monoPlayerHand = room.devCardHands.get(socket.id) || [];
            const monoCard = monoPlayerHand.find(c => c.type === 'monopoly' && !c.used);
            if (!monoCard) {
                emitActionError(socket, room, 'Немає невикористаної карти монополії!');
                return;
            }

            if (!room.playerResources) {
                room.playerResources = new Map();
            }
            if (!room.playerResources.has(socket.id)) {
                room.playerResources.set(socket.id, { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 });
            }
            const myResources = room.playerResources.get(socket.id);
            monoCard.used = true;
            let totalStolen = 0;
            const stolenFrom = {};
            for (const player of room.players) {
                if (player.id === socket.id) continue;
                if (!room.playerResources.has(player.id)) {
                    room.playerResources.set(player.id, { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 });
                }
                const playerRes = room.playerResources.get(player.id);
                const stolenCount = playerRes[resource] || 0;
                if (stolenCount > 0) {
                    playerRes[resource] -= stolenCount;
                    myResources[resource] += stolenCount;
                    totalStolen += stolenCount;
                    stolenFrom[player.id] = stolenCount;
                }
            }
            // У кімнатні події не додаємо повну руку монополіста (myResources):
            // точні ресурси кожен отримує приватно через resources-synced.
            io.to(roomCode).emit('game-state-update', {
                type: 'monopoly-completed',
                playerId: socket.id,
                resource: resource,
                stolenCount: totalStolen,
                stolenFrom: stolenFrom
            });
            io.to(roomCode).emit('monopoly-completed', {
                playerId: socket.id,
                resource: resource,
                stolenCount: totalStolen,
                stolenFrom: stolenFrom
            });
            syncResourcesToRoom(roomCode, room);
            syncDevCardsPrivately(room);
        }
}

module.exports = { handleMonopolyAction };
