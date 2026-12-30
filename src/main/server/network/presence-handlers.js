function registerPresenceHandlers(socket, dependencies) {
    const { accountServices, presenceBySocket, socketsByPlayer } = dependencies;

socket.on('presence-online', ({ sessionToken, inGame } = {}) => {
            const playerId = accountServices.getAuthenticatedAccountId(socket, sessionToken);
            if (!playerId) return;
            presenceBySocket.set(socket.id, { playerId, inGame: !!inGame });
            if (!socketsByPlayer.has(playerId)) socketsByPlayer.set(playerId, new Set());
            socketsByPlayer.get(playerId).add(socket.id);
        });
}

module.exports = { registerPresenceHandlers };
