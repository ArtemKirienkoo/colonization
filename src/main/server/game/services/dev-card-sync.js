function makeSyncDevCardsToSocket(dependencies) {
    return (function syncDevCardsToSocket(socket, room) {
    const hand = room.devCardHands && room.devCardHands.get(socket.id);
    socket.emit('sync-dev-cards', {
        devCardHands: { [socket.id]: Array.isArray(hand) ? hand : [] }
    });
});
}

function makeSyncDevCardsPrivately(dependencies) {
    const { services } = dependencies;
    const { io } = dependencies;
    return (function syncDevCardsPrivately(room) {
    for (const player of room.players) {
        const socket = io.sockets.sockets.get(player.id);
        if (socket) services.syncDevCardsToSocket(socket, room);
    }
});
}

function createDevCardSyncServices(dependencies) {
    return {
        syncDevCardsToSocket: makeSyncDevCardsToSocket(dependencies),
        syncDevCardsPrivately: makeSyncDevCardsPrivately(dependencies)
    };
}

module.exports = { createDevCardSyncServices };
