function registerGameOverDisconnectHandlers(client) {
    client.onGameOver((data) => {
        console.log('Game over:', data);
        showGameOverOverlay(data);
    });
    client.onVPSynced((data) => {
        console.log('VP synced:', data);
        if (data && data.playerVP) {
            playerVPs = new Map(Object.entries(data.playerVP));
            if (data.playerId === myPlayerId && typeof data.vp === 'number') {
                playerVPs.set(data.playerId, data.vp);
                const ve = document.getElementById('stat-vp');
                if (ve) ve.textContent = data.vp;
            }
            updateTurnOrderPanel();
        }
    });
    client.onRestartVotesUpdated((data) => {
        console.log('Restart votes updated:', data);
        updateRestartVotesUI(data);
    });
    client.onGameOverBlocked((data) => {
        console.log('Game over blocked:', data);
        showGameOverBlocked(data);
    });
    client.onRestartStarted((data) => {
        console.log('Restart started:', data);
        const overlay = document.getElementById('gameOverOverlay');
        if (overlay) overlay.style.display = 'none';
        audioManager.stopDefeatTheme();
        audioManager.stopVictoryTheme();
        setGameMenuOpen(false);
        setGamePaused(false);
        devDeckRemaining = 25;
        gameState.roads.clear();
        gameState.settlements.clear();
        gameState.resourceCards = { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 };
        gameState.devHand = [];
        gameState.devDeck = createDevDeck();
        gameState.robber = { hexKey: null, placedBy: null };
        gameState.knightCards = new Map();
        gameState.devCardHands = new Map();
        gameState.cardInProgress = false;
        gameState.roadBuildingMode = 0;
        largestArmyHolder = null;
        longestRoadHolder = null;
        largestArmyLevel = 0;
        longestRoadLevel = 0;
        serverArmyThreshold = null;
        serverRoadThreshold = null;
        isMyTurn = false;
        hasRolledThisTurn = false;
        canPerformActions = false;
        turnOrder = [];
        currentTurnPlayerId = null;
        initialPhase = {
            active: false,
            phase: 'none',
            currentPlayerId: null,
            buildOrder: [],
            currentIndex: 0,
            round: 0,
            diceRolls: new Map(),
            myRoll: null,
            canBuild: false
        };
        updateAllUI();
        setBuildMode('none');
        Dice3D.rest(document.getElementById('diceArea'));
        const d1 = document.getElementById('die1');
        const d2 = document.getElementById('die2');
        if (d1) d1.innerHTML = '<span class="die-value">⚄</span>';
        if (d2) d2.innerHTML = '<span class="die-value">⚅</span>';
        document.getElementById('total').textContent = 'Сума: 0';
        const endTurnBtn = document.getElementById('endTurnBtn');
        if (endTurnBtn) {
            endTurnBtn.title = 'Завершити хід';
            endTurnBtn.disabled = true;
            endTurnBtn.style.opacity = '0.5';
            endTurnBtn.style.cursor = 'not-allowed';
            endTurnBtn.onclick = null;
        }
        const rollBtn = document.getElementById('rollBtn');
        if (rollBtn) {
            rollBtn.disabled = true;
            rollBtn.style.opacity = '0.5';
            rollBtn.style.cursor = 'not-allowed';
        }
        const tradeBtn = document.getElementById('tradeBtn');
        if (tradeBtn) {
            tradeBtn.disabled = true;
            tradeBtn.style.opacity = '0.5';
            tradeBtn.style.cursor = 'not-allowed';
        }
        document.querySelectorAll('.build-btn').forEach(b => b.classList.remove('active'));
        robberMode = false;
        if (mapData) {
            renderMap(mapData, canvas, mapHexSize);
        }
        updateTurnOrderPanel();
        showMessage('🔄 Гра перезапускається!');
    });
}
