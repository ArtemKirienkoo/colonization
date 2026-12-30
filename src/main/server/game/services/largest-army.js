function makeUpdateLargestArmy(dependencies) {
    const { services } = dependencies;
    const { getAvailableKnightCount, ARMY_BASE_THRESHOLD } = dependencies;
    return (function updateLargestArmy(room, roomCode) {
    if (!room.largestArmy) room.largestArmy = { holderId: null, level: 0 };
    const entry = room.largestArmy;

    // Compute available (unused) knight counts from dev card hands
    const knightCounts = {};
    for (const p of room.players) {
        knightCounts[p.id] = getAvailableKnightCount(room, p.id);
    }

    // If a holder exists, check whether they still hold enough knights
    if (entry.holderId !== null) {
        const holderCount = knightCounts[entry.holderId] || 0;
        const holderMinThreshold = ARMY_BASE_THRESHOLD + entry.level;
        if (holderCount < holderMinThreshold) {
            // Holder no longer meets the minimum -> release the medal
            entry.holderId = null;
        }
    }

    if (entry.holderId === null) {
        // No holder: first one to reach the base threshold takes the medal
        let bestId = null, bestCount = 0;
        for (const [pid, count] of Object.entries(knightCounts)) {
            if (count >= ARMY_BASE_THRESHOLD && count > bestCount) {
                bestId = pid;
                bestCount = count;
            }
        }
        if (bestId) {
            entry.holderId = bestId;
            entry.level = 0;
        }
    } else {
        // Holder exists: to steal, a challenger must have MORE knights than the holder
        const holderCount = knightCounts[entry.holderId] || 0;
        let bestId = null, bestCount = 0;
        for (const [pid, count] of Object.entries(knightCounts)) {
            if (pid !== entry.holderId && count > holderCount && count > bestCount) {
                bestId = pid;
                bestCount = count;
            }
        }
        if (bestId) {
            // Someone steals the medal -> escalate
            entry.level++;
            entry.holderId = bestId;
        }
    }

    services.broadcastMedals(room, roomCode);

    // Check for victory after medal changes (largest army gives +2 VP)
    services.checkVictory(roomCode, room);
});
}

function createLargestArmyService(dependencies) {
    return {
        updateLargestArmy: makeUpdateLargestArmy(dependencies)
    };
}

module.exports = { createLargestArmyService };
