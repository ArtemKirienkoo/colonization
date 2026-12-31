function registerMatchmakingResourceSyncHandlers() {
mpClient.socket.on('collect-resources', (data) => {
        console.log('[matchmaking] collect-resources:', data);
        pendingResourceCollection = data;
        if (pendingResourceTimer) clearTimeout(pendingResourceTimer);
        pendingResourceTimer = setTimeout(flushPendingResourceCollection, diceAnimDone ? 120 : 2500);
    });
;
mpClient.socket.on('resources-synced', (data) => {
        console.log('[matchmaking] resources-synced:', data);
        // Авторитетний повний синк (rejoin / request-game-state) проходить завжди
        // (див. коментар у registerMultiplayerHandlers): rejoin-синк — це серверна
        // правда, яку клієнт втратив, а pending-дельта в ньому вже врахована.
        if (data && (data.source === 'rejoin' || data.source === 'request-game-state')) {
            if (pendingResourceTimer) {
                clearTimeout(pendingResourceTimer);
                pendingResourceTimer = null;
            }
            pendingResourceCollection = null;
            pendingServerResources = null;
        } else if (pendingResourceCollection) {
            pendingServerResources = (data && data.resources) || null;
            return;
        }
        pendingServerResources = null;
        if (data && data.resources && data.resources[myPlayerId]) {
            if (!pendingResourceCollection && preRollResources) {
                const next = data.resources[myPlayerId];
                const collected = [];
                for (const [res, newCount] of Object.entries(next)) {
                    const gained = (newCount || 0) - ((preRollResources[res] || 0));
                    if (gained > 0) {
                        for (let i = 0; i < gained; i++) collected.push({ type: res, icon: RESOURCES[res].icon, name: RESOURCES[res].name });
                    }
                }
                if (collected.length > 0) {
                    preRollResources = null;
                    gameState.resourceCards = { ...next };
                    updateResourceCardsDisplay();
                    showResourceNotification(collected);
                    return;
                }
            }
            gameState.resourceCards = { ...data.resources[myPlayerId] };
            updateResourceCardsDisplay();
        }
    });
;
mpClient.socket.on('resource-stolen', (data) => {
        console.log('[matchmaking] resource-stolen:', data);
        if (data.success && data.resource) {
            if (data.toPlayerId === myPlayerId) {
                gameState.resourceCards[data.resource]++;
            } else if (data.fromPlayerId === myPlayerId) {
                gameState.resourceCards[data.resource]--;
            }
            updateResourceCardsDisplay();
        }
    });
;
mpClient.socket.on('robber-synced', (data) => {
        console.log('[matchmaking] robber-synced:', data);
        if (data && data.robber && data.robber.hexKey) {
            gameState.robber.hexKey = data.robber.hexKey;
            gameState.robber.placedBy = data.robber.placedBy;
            if (data.robber.color) {
                gameState.robber.color = data.robber.color;
            }
            robberMode = false;
            gameState.cardInProgress = false;
            // Повертаємо кнопки, які вимкнув handleSevenRolled() при «7»
            const rollBtn = document.getElementById('rollBtn');
            if (rollBtn) { rollBtn.disabled = false; rollBtn.style.opacity = '1'; rollBtn.style.cursor = 'pointer'; }
            const tradeBtn = document.getElementById('tradeBtn');
            if (tradeBtn) { tradeBtn.disabled = false; tradeBtn.style.opacity = '1'; tradeBtn.style.cursor = 'pointer'; }
            const endTurnBtn = document.getElementById('endTurnBtn');
            if (endTurnBtn) {
                endTurnBtn.disabled = false;
                endTurnBtn.style.opacity = '1';
                endTurnBtn.style.cursor = 'pointer';
                endTurnBtn.title = 'Завершити хід';
            }
            renderMap(mapData, canvas, mapHexSize);
        }
    });
}
