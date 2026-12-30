function registerMapStorageHandlers(socket, dependencies) {
    const { createServerTopology, generateServerMap, rooms } = dependencies;

socket.on('store-map', (data = {}) => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) return;
        const { roomCode } = data;
        const room = rooms.get(roomCode);
        if (room && room.host === socket.id &&
            (room.status === 'waiting' || room.status === 'game-over')) {
            if (!room.gameState) room.gameState = generateServerMap();
            room.topology = createServerTopology(room.gameState);
        }
    });

socket.on('store-topology', (data = {}) => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) return;
        const { roomCode } = data;
        const room = rooms.get(roomCode);
        if (room && room.host === socket.id && room.status !== 'in-game') {
            room.topology = createServerTopology(room.gameState);
        }
    });
}

module.exports = { registerMapStorageHandlers };
