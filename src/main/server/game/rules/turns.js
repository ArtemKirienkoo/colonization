function isPlayersRegularTurn(room, playerId) {
    return room.gamePhase === 'regular-turn' &&
        room.turnOrder[room.currentTurnIndex] === playerId;
}

module.exports = { isPlayersRegularTurn };
