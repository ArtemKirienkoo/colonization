// Обробники гілок game-action (оригінальні тіла гілок verbatim).

function handleBuyDevCardAction(ctx) {
    const { checkVictory, emitActionError, io, requireCurrentTurnAfterRoll, room, roomCode, socket, syncDevCardsPrivately, syncResourcesToRoom, updateLargestArmy } = ctx;

{
            if (!requireCurrentTurnAfterRoll()) return;
            const playerId = socket.id;
            if (!room.devCardHands) room.devCardHands = new Map();
            if (!room.devCardHands.has(playerId)) {
                room.devCardHands.set(playerId, []);
            }
            const playerRes = room.playerResources?.get(playerId);
            if (!playerRes || playerRes.stone < 1 || playerRes.geese < 1 || playerRes.water < 1) {
                emitActionError(socket, room, 'Недостатньо ресурсів для покупки карти!');
                return;
            }
            
            // Check if deck has cards
            if (!room.devCardDeck || room.devCardDeck.length === 0) {
                emitActionError(socket, room, 'Колода карт розвитку порожня!');
                return;
            }
            
            // Deduct resources
            playerRes.stone--;
            playerRes.geese--;
            playerRes.water--;
            syncResourcesToRoom(roomCode, room);
            
            // Draw card from deck
            const card = room.devCardDeck.pop();
            card.used = false;
            card.ownerId = playerId;
            
            // Add to player's hand
            room.devCardHands.get(playerId).push(card);
            
            // Broadcast to all players
            io.to(roomCode).emit('game-state-update', {
                type: 'dev-card-purchased',
                playerId: playerId,
                remainingDeckCount: room.devCardDeck.length
            });
            socket.emit('dev-card-purchased', {
                playerId: playerId,
                card: card,
                remainingDeckCount: room.devCardDeck.length,
                playerResources: playerRes
            });
            syncDevCardsPrivately(room);

            // Recompute the largest army medal (with escalation) and broadcast,
            // so the client gets updated UNUSED knight counts for army tracking.
            updateLargestArmy(room, roomCode);

            // Check for victory after buying a dev card (VP cards give +1 VP)
            checkVictory(roomCode, room);
        }
}

module.exports = { handleBuyDevCardAction };
