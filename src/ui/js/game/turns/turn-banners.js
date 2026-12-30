function showYourTurn(data) {
    console.log('[UI] showYourTurn called with:', data, 'myPlayerId:', myPlayerId, 'isMultiplayer:', isMultiplayer);
    
    isMyTurn = true;
    hasRolledThisTurn = false;
    canPerformActions = false;
    currentTurnPlayerId = data?.playerId || myPlayerId;
    
    // Stop waiting dots if any
    if (waitingDotsTimer) {
        clearInterval(waitingDotsTimer);
        waitingDotsTimer = null;
    }
    
    // Enable roll button for this player
    const rollBtn = document.getElementById('rollBtn');
    if (rollBtn) {
        rollBtn.disabled = false;
        rollBtn.style.opacity = '1';
        rollBtn.style.cursor = 'pointer';
        console.log('[UI] Roll button enabled for player:', myPlayerId);
    }
    
    // Enable trade button for this player
    const tradeBtn = document.getElementById('tradeBtn');
    if (tradeBtn) {
        tradeBtn.disabled = false;
        tradeBtn.style.opacity = '1';
        tradeBtn.style.cursor = 'pointer';
    }
    
    // Оновлюємо кнопку endTurnBtn: «🎯 Ваш хід!» — тільки як підказка (title),
    // сама кнопка текстури без напису
    const endTurnBtn = document.getElementById('endTurnBtn');
    if (endTurnBtn && isMultiplayer) {
        endTurnBtn.title = 'Ваш хід!';
        endTurnBtn.style.display = 'inline-block';
        endTurnBtn.disabled = true; // кнопка неактивна — нею не можна завершити хід, поки не кинуті кубики
        endTurnBtn.style.opacity = '1';
        endTurnBtn.style.cursor = 'not-allowed';
        endTurnBtn.onclick = null; // прибираємо обробник
        console.log('[UI] End turn button shows "Ваш хід!" status');
    }
    
    updateTurnOrderPanel();
}
;
function showWaitingForTurn(data) {
    console.log('[UI] showWaitingForTurn called with:', data, 'myPlayerId:', myPlayerId, 'isMultiplayer:', isMultiplayer);
    
    isMyTurn = false;
    hasRolledThisTurn = false;
    canPerformActions = false;
    currentTurnPlayerId = data?.currentPlayerId || null;
    
    // Stop waiting dots if any
    if (waitingDotsTimer) {
        clearInterval(waitingDotsTimer);
        waitingDotsTimer = null;
    }
    
    // Disable roll button while waiting
    const rollBtn = document.getElementById('rollBtn');
    if (rollBtn) {
        rollBtn.disabled = true;
        rollBtn.style.opacity = '0.5';
        rollBtn.style.cursor = 'not-allowed';
        console.log('[UI] Roll button disabled - waiting for turn');
    }
    
    // Disable trade button while waiting
    const tradeBtn = document.getElementById('tradeBtn');
    if (tradeBtn) {
        tradeBtn.disabled = true;
        tradeBtn.style.opacity = '0.5';
        tradeBtn.style.cursor = 'not-allowed';
    }
    
    // Оновлюємо кнопку endTurnBtn: «⏳ Очікуємо хід інших гравців» — у title
    const endTurnBtn = document.getElementById('endTurnBtn');
    if (endTurnBtn && isMultiplayer) {
        endTurnBtn.title = 'Очікуємо хід інших гравців';
        endTurnBtn.style.display = 'inline-block';
        endTurnBtn.disabled = true;
        endTurnBtn.style.opacity = '1';
        endTurnBtn.style.cursor = 'not-allowed';
        endTurnBtn.onclick = null; // прибираємо обробник
        console.log('[UI] End turn button showing waiting status');
    }
    
    updateTurnOrderPanel();
}
