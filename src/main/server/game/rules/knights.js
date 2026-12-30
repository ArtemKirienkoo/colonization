function getAvailableKnightCount(room, playerId) {
    const hand = room.devCardHands.get(playerId) || [];
    return hand.filter(card => card.type === 'knight' && !card.used).length;
}

module.exports = { getAvailableKnightCount };
