function flushPendingResourceCollection() {
    if (pendingResourceTimer) {
        clearTimeout(pendingResourceTimer);
        pendingResourceTimer = null;
    }
    const data = pendingResourceCollection;
    pendingResourceCollection = null;
    if (!data || !data.diceTotal) return;

    let collected = [];
    const hasServerUpdates = data.resourceUpdates != null;
    const baseline = preRollResources || gameState.resourceCards;
    if (hasServerUpdates && Object.keys(data.resourceUpdates).length > 0) {
        for (const [playerId, resources] of Object.entries(data.resourceUpdates)) {
            if (playerId === myPlayerId) {
                for (const [res, newCount] of Object.entries(resources)) {
                    // Рахуємо дельту від ЗНІМКА до кидка, а не від поточного
                    // gameState.resourceCards: синхронізація ресурсів могла вже
                    // оновити картки, і тоді вікно «Отримано ресурси!» не з'являлось.
                    const oldCount = baseline[res] || 0;
                    const gained = newCount - oldCount;
                    if (gained > 0) {
                        for (let i = 0; i < gained; i++) {
                            collected.push({ type: res, icon: RESOURCES[res].icon, name: RESOURCES[res].name });
                        }
                    }
                    gameState.resourceCards[res] = newCount;
                }
            }
        }
    } else if (!hasServerUpdates) {
        collected = collectResources(data.diceTotal);
    }

    preRollResources = null;

    if (pendingServerResources && pendingServerResources[myPlayerId]) {
        gameState.resourceCards = { ...pendingServerResources[myPlayerId] };
    }
    pendingServerResources = null;

    if (collected.length > 0) {
        showResourceNotification(collected);
    }
    updateResourceCardsDisplay();
}
