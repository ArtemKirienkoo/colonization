function makeEmitActionError(dependencies) {
    return (function emitActionError(socket, room, message) {
    const playerResources = room.playerResources && room.playerResources.get(socket.id);
    const devCardHand = room.devCardHands && room.devCardHands.get(socket.id);
    socket.emit('action-error', {
        message,
        playerResources: playerResources ? { ...playerResources } : null,
        devCardHand: Array.isArray(devCardHand) ? devCardHand : null,
        robber: room.robber || null
    });
});
}

function createActionErrorService(dependencies) {
    return {
        emitActionError: makeEmitActionError(dependencies)
    };
}

module.exports = { createActionErrorService };
