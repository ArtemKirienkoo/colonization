function activateKnightCard(index){
    const card=gameState.devHand[index];
    if(card.used)return;
    
    // Check if robber is on player's territory
    if (gameState.robber.hexKey) {
        const robberHexKey = gameState.robber.hexKey;
        let hasRobberOnTerritory = false;
        
        for (const [vk, bld] of gameState.settlements) {
            if (bld.playerId !== myPlayerId) continue;
            const vert = vertexGeom.get(vk);
            if (!vert) continue;
            for (const h of vert.hexes) {
                if (hexKey(h) === robberHexKey) {
                    hasRobberOnTerritory = true;
                    break;
                }
            }
            if (hasRobberOnTerritory) break;
        }
        
        if (hasRobberOnTerritory) {
            // Move robber to desert
            const desertHex = findDesertHex();
            if (desertHex) {
                const desertHexKey = hexKey(desertHex);
                gameState.robber.hexKey = desertHexKey;
                gameState.robber.placedBy = myPlayerId;
                // Фішка на ПУСТИНІ завжди ФІОЛЕТОВА (нейтральна): «purple» є ключем
                // текстур розбійника (robber-purple.png), тож спрайт намалюється коректно.
                gameState.robber.color = 'purple';
                
                // Update knight count for largest army tracking
                const currentKnights = gameState.knightCards.get(myPlayerId) || 0;
                gameState.knightCards.set(myPlayerId, currentKnights + 1);
                checkLargestArmy();
                
                showMessage('⚔️ Рицар використано! Розбійник вигнано з ваших територій');
                updateAllUI();
                renderMap(mapData, canvas, mapHexSize);
                
                if (multiplayerClient && isMultiplayer) {
                    // Sync knight activation to server - card will be marked as used when robber is placed
                    multiplayerClient.sendGameAction('activate-knight', { cardId: card.id });
                    // Sync robber position to desert so ALL players see it
                    multiplayerClient.sendGameAction('place-robber', { hexKey: desertHexKey, fromKnight: true });
                } else {
                    // Single player - mark card as used immediately
                    card.used = true;
                    gameState.cardInProgress = false;
                }
                return;
            }
        }
    }
    
    // Robber is NOT on player's territory - card is NOT used
    showMessage('❌ Розбійник не на ваших територіях! Карта залишається у руках.');
}
