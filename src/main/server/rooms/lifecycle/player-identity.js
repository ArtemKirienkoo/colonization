// Ідентичність гравців, rejoin-токени та ремапінг ідентифікаторів після перепідключення.

function createPlayerIdentityServices(dependencies) {
    const { createRejoinToken } = dependencies;

    return {
        issueRejoinToken: (function issueRejoinToken(room, playerId, socket) {
    const token = createRejoinToken();
    if (!(room.rejoinTokens instanceof Map)) room.rejoinTokens = new Map();
    room.rejoinTokens.set(playerId, token);
    socket.emit('rejoin-credential', { roomCode: room.code, token });
}),
        normalizeDisplayName: (function normalizeDisplayName(value, fallback, maxLength) {
    const name = typeof value === 'string'
        ? value.replace(/[<>\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLength)
        : '';
    return name || fallback;
}),
        remapPlayerIdEverywhere: (function remapPlayerIdEverywhere(room, oldPlayerId, newPlayerId) {
    if (!oldPlayerId || oldPlayerId === newPlayerId) return;

    if (room.host === oldPlayerId) room.host = newPlayerId;
    const playerIndex = room.players.findIndex(p => p.id === oldPlayerId);
    if (playerIndex !== -1) {
        room.players[playerIndex].id = newPlayerId;
        room.players[playerIndex].disconnected = false;
    }

    if (Array.isArray(room.turnOrder)) {
        room.turnOrder = room.turnOrder.map(pid => pid === oldPlayerId ? newPlayerId : pid);
    }

    if (Array.isArray(room.initialBuildOrder)) {
        room.initialBuildOrder = room.initialBuildOrder.map(item =>
            item && item.playerId === oldPlayerId ? { ...item, playerId: newPlayerId } : item
        );
    }

    if (room.diceRolls instanceof Map && room.diceRolls.has(oldPlayerId)) {
        const roll = room.diceRolls.get(oldPlayerId);
        room.diceRolls.delete(oldPlayerId);
        room.diceRolls.set(newPlayerId, roll);
    }

    if (room.initialBuildProgress instanceof Map && room.initialBuildProgress.has(oldPlayerId)) {
        const progress = room.initialBuildProgress.get(oldPlayerId);
        room.initialBuildProgress.delete(oldPlayerId);
        room.initialBuildProgress.set(newPlayerId, progress);
    }

    if (room.buildings instanceof Map) {
        for (const [key, building] of room.buildings.entries()) {
            if (building && building.playerId === oldPlayerId) {
                room.buildings.set(key, { ...building, playerId: newPlayerId });
            }
        }
    }

    if (room.devCardHands instanceof Map && room.devCardHands.has(oldPlayerId)) {
        const hand = room.devCardHands.get(oldPlayerId);
        room.devCardHands.delete(oldPlayerId);
        room.devCardHands.set(newPlayerId, hand);
    }

    if (room.knightCards instanceof Map && room.knightCards.has(oldPlayerId)) {
        const cnt = room.knightCards.get(oldPlayerId);
        room.knightCards.delete(oldPlayerId);
        room.knightCards.set(newPlayerId, cnt);
    }

    if (room.playerResources instanceof Map && room.playerResources.has(oldPlayerId)) {
        const res = room.playerResources.get(oldPlayerId);
        room.playerResources.delete(oldPlayerId);
        room.playerResources.set(newPlayerId, res);
    }

    if (room.playerVP instanceof Map && room.playerVP.has(oldPlayerId)) {
        const vp = room.playerVP.get(oldPlayerId);
        room.playerVP.delete(oldPlayerId);
        room.playerVP.set(newPlayerId, vp);
    }
    if (room.rejoinTokens instanceof Map && room.rejoinTokens.has(oldPlayerId)) {
        room.rejoinTokens.delete(oldPlayerId);
    }

    // Розбійник: placedBy бере участь у виробництві — ресурси пограбованого
    // гекса йдуть саме тому, хто поставив розбійника. Без ремапу після rejoin
    // placedBy залишався на СТАРОМУ socket-id, якого вже немає серед актуальних
    // гравців => у циклі виробництва resourceGains.has(placedBy) = false, і
    // ресурс пограбованого гекса тихо зникав («розбійник не працює: хто поставив
    // фігурку — ресурс не отримав»).
    if (room.robber && room.robber.placedBy === oldPlayerId) {
        room.robber.placedBy = newPlayerId;
    }
}),
        pruneGhostPlayerEntries: (function pruneGhostPlayerEntries(room) {
    const ids = new Set(room.players.map(p => p.id));
    for (const mapName of ['devCardHands', 'knightCards', 'playerResources', 'playerVP']) {
        const m = room[mapName];
        if (!(m instanceof Map)) continue;
        for (const key of Array.from(m.keys())) {
            if (!ids.has(key)) m.delete(key);
        }
    }
    if (Array.isArray(room.turnOrder)) {
        room.turnOrder = room.turnOrder.filter(pid => ids.has(pid));
    }
})
    };
}

module.exports = { createPlayerIdentityServices };
