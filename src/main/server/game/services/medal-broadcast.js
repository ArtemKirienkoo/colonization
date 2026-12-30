function makeBroadcastMedals(dependencies) {
    const { computeLongestRoadServer, ARMY_BASE_THRESHOLD, ROAD_BASE_THRESHOLD, io } = dependencies;
    return (function broadcastMedals(room, roomCode) {
    const medals = {
        largestArmy: room.largestArmy || { holderId: null, level: 0 },
        longestRoad: room.longestRoad || { holderId: null, level: 0 }
    };
    // Send authoritative AVAILABLE (unused) knight counts for ALL players so the client can
    // display the correct threshold and who currently holds the medal
    const knightCardsData = {};
    if (room.devCardHands) {
        for (const [pid, hand] of room.devCardHands) {
            knightCardsData[pid] = hand.filter(c => c.type === 'knight' && !c.used).length;
        }
    }
    medals.knightCards = knightCardsData;

    // Send authoritative road lengths for ALL players
    const roadLengthsData = {};
    for (const p of room.players) {
        roadLengthsData[p.id] = computeLongestRoadServer(room, p.id);
    }
    medals.roadLengths = roadLengthsData;

    // Thresholds for VISUAL display: how many a challenger needs to steal the medal
    const armyHolderId = medals.largestArmy.holderId;
    const armyHolderCount = armyHolderId ? (knightCardsData[armyHolderId] || 0) : 0;
    medals.armyThreshold = armyHolderId ? armyHolderCount + 1 : ARMY_BASE_THRESHOLD;

    const roadHolderId = medals.longestRoad.holderId;
    const roadHolderCount = roadHolderId ? (roadLengthsData[roadHolderId] || 0) : 0;
    medals.roadThreshold = roadHolderId ? roadHolderCount + 1 : ROAD_BASE_THRESHOLD;

    io.to(roomCode).emit('medals-synced', medals);
});
}

function createMedalBroadcastService(dependencies) {
    return {
        broadcastMedals: makeBroadcastMedals(dependencies)
    };
}

module.exports = { createMedalBroadcastService };
