function registerDevCardsRobberHandlers(client) {
    client.onRobberSynced((data) => {
        console.log('Robber synced:', data);
        if (data && data.robber) {
            if (data.robber.hexKey) {
                gameState.robber.hexKey = data.robber.hexKey;
                gameState.robber.placedBy = data.robber.placedBy;
                if (data.robber.color) {
                    gameState.robber.color = data.robber.color;
                }
            }
            robberMode = false;
            gameState.cardInProgress = false;
            renderMap(mapData, canvas, mapHexSize);
            if (isMyTurn) {
                const rollBtn = document.getElementById('rollBtn');
                if (rollBtn) { rollBtn.disabled = false; rollBtn.style.opacity = '1'; rollBtn.style.cursor = 'pointer'; }
                const tradeBtn = document.getElementById('tradeBtn');
                if (tradeBtn) { tradeBtn.disabled = false; tradeBtn.style.opacity = '1'; tradeBtn.style.cursor = 'pointer'; }
                const endTurnBtn = document.getElementById('endTurnBtn');
                if (endTurnBtn && !robberMode && !gameState.cardInProgress) {
                    endTurnBtn.disabled = false;
                    endTurnBtn.style.opacity = '1';
                    endTurnBtn.style.cursor = 'pointer';
                    endTurnBtn.title = 'Завершити хід';
                }
            }
            console.log('[UI] Robber placed successfully at:', data.robber.hexKey);
        }
    });

    client.onDevCardPurchased((data) => {
        console.log('Dev card purchased:', data);
        if (data.playerId === myPlayerId) {
            if (data.playerResources) {
                gameState.resourceCards = { ...data.playerResources };
            }
            if (data.card) {
                gameState.devHand.push(data.card);
                const info = getDevCardInfo(data.card.type);
                showMessage('📜 Отримано: ' + info.icon + ' ' + info.name);
            }
            if (typeof data.remainingDeckCount === 'number') {
                devDeckRemaining = data.remainingDeckCount;
                gameState.devDeck.length = devDeckRemaining;
            }
            updateAllUI();
            renderMap(mapData, canvas, mapHexSize);
        } else {
            if (typeof data.remainingDeckCount === 'number') {
                devDeckRemaining = data.remainingDeckCount;
                gameState.devDeck.length = devDeckRemaining;
                updateDevHandDisplay();
            }
        }
    });

    client.onMonopolyCompleted((data) => {
        console.log('Monopoly completed:', data);
        if (data.playerId === myPlayerId) {
            if (data.myResources) {
                gameState.resourceCards = { ...data.myResources };
            }
            showMessage('👑 Монополія! Захоплено ' + data.stolenCount + ' ' + RESOURCES[data.resource].name + '!');
            updateAllUI();
        } else if (data.stolenFrom && data.stolenFrom[myPlayerId] !== undefined) {
            const stolenCount = data.stolenFrom[myPlayerId] || 0;
            if (stolenCount > 0) {
                gameState.resourceCards[data.resource] = (gameState.resourceCards[data.resource] || 0) - stolenCount;
                showMessage('😢 У вас захоплено ' + stolenCount + ' ' + RESOURCES[data.resource].name + ' монополією!');
                updateAllUI();
            }
        }
    });

    client.onPlentyActivated((data) => {
        console.log('Plenty activated:', data);
        if (data.playerId === myPlayerId) {
            const plentyCard = gameState.devHand.find(c => c.type === 'plenty' && !c.used);
            if (plentyCard) {
                plentyCard.used = true;
                updateDevHandDisplay();
            }
        }
    });

    client.onKnightActivated((data) => {
        console.log('Knight activated:', data);
        if (data.playerId === myPlayerId) {
            const knightCard = gameState.devHand.find(c => c.type === 'knight' && !c.used);
            if (knightCard) {
                knightCard.used = true;
                updateDevHandDisplay();
                if (!isMultiplayer) {
                    checkLargestArmy();
                }
                updateBuildStats();
                showMessage('⚔️ Рицар використано!');
            }
        }
    });

    client.onRoadsActivated((data) => {
        console.log('Roads card activated:', data);
        if (data.playerId === myPlayerId) {
            const roadsCard = gameState.devHand.find(c => c.type === 'roads' && !c.used);
            if (roadsCard) {
                roadsCard.used = true;
                updateDevHandDisplay();
                showMessage('🛤️ Карта "Дороги" використана!');
            }
        }
    });

    client.onSyncDevCards((data) => {
        console.log('Sync dev cards:', data);
        if (data.devCardHands) {
            const myHand = data.devCardHands[myPlayerId];
            if (myHand && Array.isArray(myHand)) {
                gameState.devHand = myHand;
                updateDevHandDisplay();
                if (!isMultiplayer) {
                    checkLargestArmy();
                }
                updateBuildStats();
            }
            if (typeof data.remainingDeckCount === 'number') {
                devDeckRemaining = data.remainingDeckCount;
                gameState.devDeck.length = devDeckRemaining;
                updateDevHandDisplay();
            }
        }
    });
}
