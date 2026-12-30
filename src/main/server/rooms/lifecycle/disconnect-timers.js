// Таймери очікування повернення гравців (60 с grace period).

function createDisconnectTimerServices(dependencies) {
    const { disconnectTimers } = dependencies;

    return {
        clearDisconnectTimer: (function clearDisconnectTimer(roomCode, socketId) {
    const key = roomCode + ':' + socketId;
    const entry = disconnectTimers.get(key);
    if (entry) {
        clearTimeout(entry.timer);
        disconnectTimers.delete(key);
    }
}),
        clearAllDisconnectTimersForRoom: (function clearAllDisconnectTimersForRoom(roomCode) {
    const prefix = roomCode + ':';
    for (const [key, entry] of disconnectTimers) {
        if (key.startsWith(prefix)) {
            clearTimeout(entry.timer);
            disconnectTimers.delete(key);
        }
    }
}),
        hasPendingDisconnectTimers: (function hasPendingDisconnectTimers(roomCode) {
    const prefix = roomCode + ':';
    for (const key of disconnectTimers.keys()) {
        if (key.startsWith(prefix)) return true;
    }
    return false;
})
    };
}

module.exports = { createDisconnectTimerServices };
