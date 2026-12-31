function handleSevenRolled() {
    if (robberMode) {
        showMessage('Спочатку розмістіть розбійника!');
        return;
    }
    if (gameState.roadBuildingMode > 0 || gameState.cardInProgress) {
        showMessage('Спочатку завершіть поточну дію!');
        return;
    }
    if (isMultiplayer && !canPerformMultiplayerActions()) {
        showMessage('Зараз не ваш хід!');
        return;
    }
    
    // Block ALL actions until robber is placed
    gameState.cardInProgress = true;
    robberMode = true;
    setBuildMode('none');
    
    // Disable roll, trade, end-turn buttons
    const rollBtn = document.getElementById('rollBtn');
    if (rollBtn) { rollBtn.disabled = true; rollBtn.style.opacity = '0.5'; rollBtn.style.cursor = 'not-allowed'; }
    const tradeBtn = document.getElementById('tradeBtn');
    if (tradeBtn) { tradeBtn.disabled = true; tradeBtn.style.opacity = '0.5'; tradeBtn.style.cursor = 'not-allowed'; }
    const endTurnBtn = document.getElementById('endTurnBtn');
    if (endTurnBtn) { 
        endTurnBtn.disabled = true; 
        endTurnBtn.style.opacity = '0.5'; 
        endTurnBtn.style.cursor = 'not-allowed'; 
        endTurnBtn.onclick = null; // Remove click handler
    }
    
    showMessage('🎲 Випало 7! Клікніть на гекс іншого гравця, щоб розмістити розбійника');
}
;
function getAvailableHexesForRobber() {
    if (!mapData || !vertexGeom) return [];
    
    const available = [];
    const ls = new Set();
    [mapData.center, ...mapData.ring1, ...mapData.ring2].forEach(h => ls.add(hexKey(h)));
    
    // In single-player mode, allow placing on any land hex (except desert and current robber position)
    if (!isMultiplayer) {
        for (const h of allHexes) {
            const k = hexKey(h);
            if (!ls.has(k)) continue;
            const res = mapData.resources.get(k);
            if (res === 'desert') continue;
            if (gameState.robber.hexKey === k) continue; // Skip if robber already here
            const num = mapData.numbers.get(k);
            available.push({ hex: h, key: k, number: num, resource: res, ownerPlayerId: null });
        }
        return available;
    }
    
    // In multiplayer, find all hexes that belong to OTHER players
    const opponentHexes = new Map(); // hexKey -> playerId (owner)
    
    for (const [vk, bld] of gameState.settlements) {
        if (bld.playerId === myPlayerId) continue; // Skip my own buildings
        const vert = vertexGeom.get(vk);
        if (!vert) continue;
        for (const h of vert.hexes) {
            const k = hexKey(h);
            if (!ls.has(k)) continue;
            const res = mapData.resources.get(k);
            if (res === 'desert') continue; // Skip desert
            if (gameState.robber.hexKey === k) continue; // Skip if robber already here
            opponentHexes.set(k, bld.playerId);
        }
    }
    
    // Build available list
    for (const [k, playerId] of opponentHexes) {
        for (const h of allHexes) {
            if (hexKey(h) === k) {
                const num = mapData.numbers.get(k);
                const res = mapData.resources.get(k);
                available.push({ hex: h, key: k, number: num, resource: res, ownerPlayerId: playerId });
                break;
            }
        }
    }
    
    // Якщо немає гексів із чужими поселеннями (наприклад усі вже під розбійником),
    // дозволяємо будь-який не-пустельний гекс — інакше хід на «7» стає тупіком.
    if (available.length === 0) {
        for (const h of allHexes) {
            const k = hexKey(h);
            if (!ls.has(k)) continue;
            const res = mapData.resources.get(k);
            if (res === 'desert') continue;
            if (gameState.robber.hexKey === k) continue;
            available.push({ hex: h, key: k, number: mapData.numbers.get(k), resource: res, ownerPlayerId: null });
        }
    }

    return available;
}
;
function placeRobber(targetHexKey) {
    if (!robberMode) return false;
    
    const available = getAvailableHexesForRobber();
    const target = available.find(h => h.key === targetHexKey);
    
    if (!target) {
        showMessage('Не можна розмістити розбійника тут! Виберіть гекс іншого гравця.');
        return false;
    }
    
    // Update local robber position immediately for visual feedback
    gameState.robber.hexKey = targetHexKey;
    gameState.robber.placedBy = myPlayerId;
    // Колір фішки = колір гравця, що поставив розбійника (синхронно з сервером)
    if (typeof myPlayerColor !== 'undefined' && myPlayerColor) {
        gameState.robber.color = myPlayerColor;
    }
    
    // Render map to show updated robber position
    renderMap(mapData, canvas, mapHexSize);
    
    // Sync in multiplayer - DON'T reset robberMode yet, wait for server confirmation
    // The server handles resource theft automatically when placing the robber
    if (multiplayerClient && isMultiplayer) {
        multiplayerClient.sendGameAction('place-robber', { hexKey: targetHexKey });
        
        // Keep robberMode and cardInProgress active until server confirms via robber-synced
        // This prevents the player from taking other actions before the server validates
    } else {
        // Single player - immediately reset state
        gameState.cardInProgress = false;
        robberMode = false;
        
        // Re-enable buttons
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
    }
    
    return true;
}
;
function findDesertHex() {
    if (!mapData) return null;
    // Check the center hex first (desert is always placed on the center by generateMap)
    if (mapData.center && mapData.resources.get(hexKey(mapData.center)) === 'desert') {
        return mapData.center;
    }
    for (const h of mapData.ring1) {
        if (mapData.resources.get(hexKey(h)) === 'desert') return h;
    }
    for (const h of mapData.ring2) {
        if (mapData.resources.get(hexKey(h)) === 'desert') return h;
    }
    return null;
}
