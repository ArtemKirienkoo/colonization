function makeGetBuildingsArray(dependencies) {
    return (function getBuildingsArray(room) {
    return Array.from(room.buildings.entries()).map(([key, val]) => ({key, ...val}));
});
}

function makeSyncBuildingsToRoom(dependencies) {
    const { services } = dependencies;
    const { io } = dependencies;
    return (function syncBuildingsToRoom(roomCode, room) {
    const buildingsData = services.getBuildingsArray(room);
    io.to(roomCode).emit('sync-buildings', { buildings: buildingsData });
    return buildingsData;
});
}

function createBuildingSyncServices(dependencies) {
    return {
        getBuildingsArray: makeGetBuildingsArray(dependencies),
        syncBuildingsToRoom: makeSyncBuildingsToRoom(dependencies)
    };
}

module.exports = { createBuildingSyncServices };
