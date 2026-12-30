function registerMatchmakingDevCardMedalHandlers() {
mpClient.socket.on('dev-card-purchased', (data) => {
        console.log('[matchmaking] dev-card-purchased:', data);
        if (data.playerId === myPlayerId) {
            if (data.playerResources) {
                gameState.resourceCards = { ...data.playerResources };
            }
            if (data.card) {
                gameState.devHand.push(data.card);
                const info = getDevCardInfo(data.card.type);
            }
            if (typeof data.remainingDeckCount === 'number') {
                devDeckRemaining = data.remainingDeckCount;
                gameState.devDeck.length = devDeckRemaining;
                updateDevHandDisplay();
            }
            updateResourceCardsDisplay();
        }
    });
;
mpClient.socket.on('dev-card-played', (data) => {
        console.log('[matchmaking] dev-card-played:', data);
        if (data.playerId === myPlayerId && data.cardType) {
            // Remove card from hand
            const idx = gameState.devHand.findIndex(c => c.type === data.cardType && !c.played);
            if (idx !== -1) {
                gameState.devHand.splice(idx, 1);
                updateDevHandDisplay();
            }
        }
    });
;
mpClient.socket.on('medals-synced', (data) => {
        console.log('[matchmaking] medals-synced:', data);
        if (data && data.largestArmy) {
            largestArmyHolder = data.largestArmy.holderId;
            largestArmyLevel = data.largestArmy.level || 0;
        }
        if (data && data.longestRoad) {
            longestRoadHolder = data.longestRoad.holderId;
            longestRoadLevel = data.longestRoad.level || 0;
        }
        if (data && data.knightCards) {
            gameState.knightCards = new Map(Object.entries(data.knightCards));
        }
        if (data && data.roadLengths) {
            gameState.roadLengths = data.roadLengths;
        }
        updateBuildStats();
    });
;
mpClient.socket.on('sync-dev-cards', (data) => {
        console.log('[matchmaking] sync-dev-cards:', data);
        if (data && data.devCardHands) {
            const myHand = data.devCardHands[myPlayerId] || [];
            gameState.devHand = myHand;
            updateDevHandDisplay();
        }
    });
}
