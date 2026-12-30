// Обробники гілок game-action (оригінальні тіла гілок verbatim).

function handleSyncResourcesAction(ctx) {
{
            // ЗАБЛОКОВАНО: клієнт не може диктувати серверу кількість своїх ресурсів.
            // Сервер сам веде room.playerResources як авторитетне джерело правди.
            // Клієнт отримує оновлені реси через resources-synced від сервера.
            console.warn('[sync-resources] Ignored client resource sync — server is authoritative');
        }
}

function handleBankTradeAction(ctx) {
    const { RESOURCE_TYPES, emitActionError, getBestTradeRatioServer, payload, requireCurrentTurnAfterRoll, room, roomCode, socket, syncResourcesToRoom } = ctx;

{
            if (!requireCurrentTurnAfterRoll()) return;
            const { fromResource, toResource } = payload || {};
            if (!RESOURCE_TYPES.includes(fromResource) || !RESOURCE_TYPES.includes(toResource) ||
                fromResource === toResource) {
                emitActionError(socket, room, 'Невірно обрано ресурси для обміну!');
                return;
            }
            const ratio = getBestTradeRatioServer(room, socket.id, fromResource);
            const playerRes = room.playerResources && room.playerResources.get(socket.id);
            if (!playerRes || (playerRes[fromResource] || 0) < ratio) {
                emitActionError(socket, room, 'Недостатньо ресурсів для обміну!');
                return;
            }
            playerRes[fromResource] -= ratio;
            playerRes[toResource] = (playerRes[toResource] || 0) + 1;
            syncResourcesToRoom(roomCode, room);
            socket.emit('bank-trade-completed', { fromResource, toResource, ratio });
        }
}

module.exports = { handleSyncResourcesAction, handleBankTradeAction };
