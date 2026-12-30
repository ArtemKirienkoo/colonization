function makeCheckDiceRollsComplete(dependencies) {
    const { io } = dependencies;
    return (function checkDiceRollsComplete(roomCode, room) {
    // Calculate build order (highest to lowest)
    const rolls = Array.from(room.diceRolls.entries()).map(([playerId, total]) => ({
        playerId,
        total
    }));
    rolls.sort((a, b) => b.total - a.total);

    // In case of tie, re-roll is needed
    const totals = rolls.map(r => r.total);
    const uniqueTotals = new Set(totals);
    if (uniqueTotals.size < rolls.length) {
        const tiedPlayers = [];
        for (let i = 0; i < rolls.length; i++) {
            for (let j = i + 1; j < rolls.length; j++) {
                if (rolls[i].total === rolls[j].total) {
                    if (!tiedPlayers.includes(rolls[i].playerId)) tiedPlayers.push(rolls[i].playerId);
                    if (!tiedPlayers.includes(rolls[j].playerId)) tiedPlayers.push(rolls[j].playerId);
                }
            }
        }

        // Clear only tied players' rolls
        for (const pid of tiedPlayers) {
            room.diceRolls.delete(pid);
        }

        io.to(roomCode).emit('dice-tie', {
            players: tiedPlayers,
            message: 'Нічия! Перекиньте кубики'
        });
        return;
    }

    room.initialBuildOrder = rolls;
    room.turnOrder = rolls.map(r => r.playerId); // Same order for regular turns
    room.gamePhase = 'initial-build';
    room.currentInitialBuildIndex = 0;
    room.initialBuildRoundComplete = false;

    // Track each player's built items during initial phase
    room.initialBuildProgress = new Map(); // playerId -> {settlements: number, roads: number}
    for (const p of room.players) {
        room.initialBuildProgress.set(p.id, { settlements: 0, roads: 0 });
    }

    // Notify the first player to build
    const firstPlayerId = rolls[0].playerId;
    io.to(roomCode).emit('initial-build-start', {
        order: rolls,
        currentPlayerId: firstPlayerId,
        round: 0
    });

    // Tell the first player it's their turn
    io.to(firstPlayerId).emit('initial-build-your-turn', {
        playerId: firstPlayerId,
        order: rolls
    });

    // Tell others they're waiting
    for (let i = 1; i < rolls.length; i++) {
        const pid = rolls[i].playerId;
        io.to(pid).emit('initial-build-waiting', {
            currentPlayerId: firstPlayerId,
            yourPosition: i,
            order: rolls
        });
    }
});
}

function createDiceCompletionService(dependencies) {
    return {
        checkDiceRollsComplete: makeCheckDiceRollsComplete(dependencies)
    };
}

module.exports = { createDiceCompletionService };
