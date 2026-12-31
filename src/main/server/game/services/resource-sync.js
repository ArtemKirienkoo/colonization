function makeSyncResourcesToRoom(dependencies) {
    const { io } = dependencies;
    // Приватна синхронізація: кожен гравець отримує ЛИШЕ власні точні ресурси.
    // Раніше повна мапа ресурсів усіх гравців розсилася всім кімнатним сокетам,
    // що дозволяло читати чужі руки через WS-фрейми (інформаційний чіт).
    return (function syncResourcesToRoom(roomCode, room) {
        if (!room || !(room.playerResources instanceof Map)) return;
        for (const player of room.players || []) {
            const res = room.playerResources.get(player.id);
            if (!res) continue;
            const socket = io.sockets.sockets.get(player.id);
            if (socket) {
                socket.emit('resources-synced', { resources: { [player.id]: { ...res } } });
            }
        }
    });
}

function createResourceSyncService(dependencies) {
    return {
        syncResourcesToRoom: makeSyncResourcesToRoom(dependencies)
    };
}

module.exports = { createResourceSyncService };
