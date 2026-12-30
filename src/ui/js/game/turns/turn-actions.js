function handleRegularDiceRoll() {
    console.log('[UI] handleRegularDiceRoll called, isMyTurn:', isMyTurn, 'hasRolledThisTurn:', hasRolledThisTurn, 'canPerformActions:', canPerformActions, 'myPlayerId:', myPlayerId);
    
    if (initialPhase.active && initialPhase.phase === 'dice-roll') {
        showMessage('Спочатку киньте кубики для визначення черги!');
        return;
    }
    if (initialPhase.active && initialPhase.phase === 'initial-build') {
        showMessage('Зараз триває початкове будівництво!');
        return;
    }
    if (!isMyTurn) {
        console.log('[UI] Cannot roll - not my turn!');
        showMessage('Зараз не ваш хід!');
        return;
    }
    if (robberMode) {
        showMessage('Спочатку розмістіть розбійника!');
        return;
    }
    if (hasRolledThisTurn) {
        showMessage('Ви вже кинули кубики!');
        return;
    }
    if (gameState.roadBuildingMode > 0 || gameState.cardInProgress) {
        showMessage('Спочатку завершіть поточну дію!');
        return;
    }

    // Roll 2 dice - генеруємо значення
    const die1 = Math.floor(Math.random() * 6) + 1;
    const die2 = Math.floor(Math.random() * 6) + 1;
    const total = die1 + die2;
    
    hasRolledThisTurn = true;
    canPerformActions = true;
    
    // В мультиплеєрі просимо сервер кинути кубики — сервер сам генерує випадкові значення,
    // клієнт не передає die1/die2 (захист від підробки результату кидка)
    // Анімацію і результат показуємо після отримання regular-dice-rolled від сервера
    if (multiplayerClient && isMultiplayer) {
        multiplayerClient.rollRegularDice();
    } else {
        // Одиночна гра — локальна анімація (3D-кубики)
        audioManager.playDiceSound();
        const d1 = document.getElementById('die1');
        const d2 = document.getElementById('die2');
        Dice3D.play(document.getElementById('diceArea'), die1, die2, {
            onDone: function () {
                d1.innerHTML = '<span class="die-value">' + '⚀⚁⚂⚃⚄⚅'[die1-1] + '</span>';
                d2.innerHTML = '<span class="die-value">' + '⚀⚁⚂⚃⚄⚅'[die2-1] + '</span>';
                document.getElementById('total').textContent = 'Сума: ' + total;
                // Check for 7
                if (total === 7) {
                    handleSevenRolled();
                } else {
                    showResourceNotification(collectResources(total));
                }
            }
        });
    }
    
    // Show end turn button (enable it) - with delay to match dice animation
    const endTurnBtn = document.getElementById('endTurnBtn');
    if (endTurnBtn) {
        endTurnBtn.style.display = 'inline-block';
        endTurnBtn.disabled = true;
        endTurnBtn.title = 'Завершити хід';
        endTurnBtn.style.opacity = '0.5';
        endTurnBtn.style.cursor = 'not-allowed';
        endTurnBtn.onclick = null;
        // Затримка — буквально кілька мс після кидка (було 1500мс)
        setTimeout(() => {
            // Don't enable if robber still needs to be placed
            if (robberMode || gameState.cardInProgress) return;
            endTurnBtn.disabled = false;
            endTurnBtn.style.opacity = '1';
            endTurnBtn.style.cursor = 'pointer';
        }, 40);
    }
}
;
function handleEndTurn() {
    console.log('[UI] handleEndTurn called, isMyTurn:', isMyTurn, 'hasRolledThisTurn:', hasRolledThisTurn, 'myPlayerId:', myPlayerId);
    
    // Блокуємо завершення ходу до розміщення розбійника або завершення карти.
    if (robberMode) {
        showMessage('Спочатку розмістіть розбійника!');
        return;
    }
    if (gameState.cardInProgress || gameState.roadBuildingMode > 0) {
        showMessage('Спочатку завершіть поточну дію!');
        return;
    }
    
    if (!isMyTurn) {
        console.log('[UI] Cannot end turn - not my turn!');
        showMessage('Зараз не ваш хід!');
        return;
    }
    if (!hasRolledThisTurn) {
        showMessage('Спочатку киньте кубики!');
        return;
    }
    
    console.log('[UI] Turn ended, switching to waiting state');
    
    // Update UI to show waiting state immediately
    const endTurnBtn = document.getElementById('endTurnBtn');
    if (endTurnBtn && isMultiplayer) {
        endTurnBtn.title = 'Очікуємо хід інших гравців';
        endTurnBtn.disabled = true;
        endTurnBtn.style.display = 'inline-block';
        endTurnBtn.style.opacity = '1';
        endTurnBtn.style.cursor = 'not-allowed';
        console.log('[UI] End turn button updated to waiting state');
    }
    
    setBuildMode('none');
    
    if (multiplayerClient && isMultiplayer) {
        console.log('[UI] Sending end-turn to server');
        multiplayerClient.endTurn();
        // Request game state sync from server to get latest buildings
        setTimeout(() => {
            console.log('[UI] Requesting game state sync after end turn');
            multiplayerClient.requestGameStateSync();
        }, 500);
    } else {
        // Single player mode - just show waiting message
        showMessage('Хід завершено');
    }
}
