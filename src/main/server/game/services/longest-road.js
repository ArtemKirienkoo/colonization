function makeUpdateLongestRoad(dependencies) {
    const { services } = dependencies;
    const { computeLongestRoadServer, ROAD_BASE_THRESHOLD } = dependencies;
    return (function updateLongestRoad(room, roomCode) {
    if (!room.longestRoad) room.longestRoad = { holderId: null, level: 0 };
    const entry = room.longestRoad;

    // Compute each player's longest road
    const roadLengths = {};
    for (const p of room.players) {
        roadLengths[p.id] = computeLongestRoadServer(room, p.id);
    }

    // If a holder exists, check whether they still hold the required minimum
    if (entry.holderId !== null) {
        const holderLen = roadLengths[entry.holderId] || 0;
        const holderMinThreshold = ROAD_BASE_THRESHOLD + entry.level;
        if (holderLen < holderMinThreshold) {
            // Holder no longer meets the minimum -> release the medal
            entry.holderId = null;
        }
    }

    if (entry.holderId === null) {
        // No holder: first one to reach the base threshold takes the medal
        let bestId = null, bestLen = 0;
        for (const [pid, len] of Object.entries(roadLengths)) {
            if (len >= ROAD_BASE_THRESHOLD && len > bestLen) {
                bestId = pid;
                bestLen = len;
            }
        }
        if (bestId) {
            entry.holderId = bestId;
            entry.level = 0;
        }
    } else {
        // Holder exists: to steal, a challenger must have a LONGER road than the holder
        const holderLen = roadLengths[entry.holderId] || 0;
        let bestId = null, bestLen = 0;
        for (const [pid, len] of Object.entries(roadLengths)) {
            if (pid !== entry.holderId && len > holderLen && len > bestLen) {
                bestId = pid;
                bestLen = len;
            }
        }
        if (bestId) {
            // Someone steals the medal -> escalate
            entry.level++;
            entry.holderId = bestId;
        }
    }

    services.broadcastMedals(room, roomCode);

    // Check for victory after medal changes (longest road gives +2 VP)
    services.checkVictory(roomCode, room);
});
}

function createLongestRoadService(dependencies) {
    return {
        updateLongestRoad: makeUpdateLongestRoad(dependencies)
    };
}

module.exports = { createLongestRoadService };
