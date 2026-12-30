function computePublicVictoryPointsServer(room, playerId) {
    let vp = 0;
    if (room.buildings) {
        for (const building of room.buildings.values()) {
            if (building.playerId !== playerId) continue;
            if (building.type === 'settlement') vp += 1;
            else if (building.type === 'city') vp += 2;
        }
    }
    if (room.largestArmy && room.largestArmy.holderId === playerId) vp += 2;
    if (room.longestRoad && room.longestRoad.holderId === playerId) vp += 2;
    return vp;
}

function getPublicVictoryPointsForRoom(room) {
    const publicVP = {};
    for (const player of room.players) {
        publicVP[player.id] = computePublicVictoryPointsServer(room, player.id);
    }
    return publicVP;
}

function computeVictoryPointsServer(room, playerId) {
    let vp = computePublicVictoryPointsServer(room, playerId);
    if (room.devCardHands) {
        const hand = room.devCardHands.get(playerId) || [];
        for (const card of hand) {
            if (card && card.type && card.type.startsWith('vp_') && !card.used) vp++;
        }
    }
    return vp;
}

module.exports = { computePublicVictoryPointsServer, getPublicVictoryPointsForRoom, computeVictoryPointsServer };
