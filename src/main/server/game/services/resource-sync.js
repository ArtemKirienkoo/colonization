function makeSyncResourcesToRoom(dependencies) {
    const { io } = dependencies;
    return (function syncResourcesToRoom(roomCode, room) {
    const resources = {};
    for (const [playerId, playerResources] of room.playerResources || []) {
        resources[playerId] = { ...playerResources };
    }
    io.to(roomCode).emit('resources-synced', { resources });
});
}

function createResourceSyncService(dependencies) {
    return {
        syncResourcesToRoom: makeSyncResourcesToRoom(dependencies)
    };
}

module.exports = { createResourceSyncService };
