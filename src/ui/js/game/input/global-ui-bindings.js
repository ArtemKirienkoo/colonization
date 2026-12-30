window.addEventListener('resize', () => {
    if (mapData) {
        resizeCanvas();
        const newHexSize = calculateHexSize();
        renderMap(mapData, canvas, newHexSize);
    }
});
;
document.addEventListener('click', (e) => {
    // Vote to restart the game (або «Реванш» у матчмейкінгу)
    if (e.target && e.target.id === 'voteRestartBtn') {
        audioManager.playClickSound();
        if (hasVotedRestart) return;
        
        hasVotedRestart = true;
        const voteBtn = document.getElementById('voteRestartBtn');
        if (voteBtn) {
            voteBtn.disabled = true;
            voteBtn.style.opacity = '0.5';
            voteBtn.style.cursor = 'not-allowed';
            voteBtn.textContent = isMatchmakingMode ? '♻️ Ви підтвердили реванш' : 'Ви проголосували';
        }
        // Позначаємо себе ✓ у списку (реванш)
        markMyGameOverStatus('✅', '#27ae60');
        
        if (multiplayerClient && isMultiplayer) {
            multiplayerClient.voteRestart();
        }
        return;
    }
    
    // «Новий суперник» (тільки матчмейкінг): ставимо ✗, повертаємось у пошук
    if (e.target && e.target.id === 'findNewOpponentBtn') {
        audioManager.playClickSound();
        // Позначаємо себе ✗ (шукаємо нового суперника)
        markMyGameOverStatus('✗', '#e74c3c');

        // Блокуємо всі кнопки цього вікна, показуємо статус пошуку
        const voteBtn = document.getElementById('voteRestartBtn');
        if (voteBtn) { voteBtn.disabled = true; voteBtn.style.opacity = '0.5'; voteBtn.style.cursor = 'not-allowed'; }
        const selfBtn = document.getElementById('findNewOpponentBtn');
        if (selfBtn) {
            selfBtn.disabled = true;
            selfBtn.style.opacity = '0.5';
            selfBtn.style.cursor = 'not-allowed';
            selfBtn.textContent = '🔎 Пошук нового суперника...';
        }
        const status = document.getElementById('restartVotesStatus');
        if (status) { status.textContent = 'Пошук нового суперника...'; status.style.color = '#f1c40f'; }

        // Надсилаємо серверу запит: вийти з кімнати і повернутись у чергу матчмейкінгу
        if (multiplayerClient && multiplayerClient.socket) {
            multiplayerClient.socket.emit('matchmaking-new-opponent', { roomCode: roomCode });
        }
        // Відкриваємо окреме вікно пошуку (як у splash): «Пошук...» →
        // «Суперника знайдено!» (2 с) → і лише ТОДІ перехід у нову катку.
        // Без цього миттєвий матч «промтом» перекидав обох у гру без вікна підбору.
        showMmSearchOverlay();
        return;
    }

    // Скасування пошуку нового суперника: лишаємо чергу, повертаємось у вікно завершення
    if (e.target && e.target.id === 'mmSearchCancelBtn') {
        audioManager.playClickSound();
        if (multiplayerClient && multiplayerClient.socket) {
            multiplayerClient.socket.emit('leave-matchmaking');
        }
        hideMmSearchOverlay();
        const goOverlay = document.getElementById('gameOverOverlay');
        if (goOverlay) goOverlay.style.display = 'flex';
        return;
    }

    // Exit to splash screen - RETURN to the created room window (NOT room list, NOT leaving the room)
    if (e.target && e.target.id === 'gameOverExitBtn') {
        audioManager.playClickSound();
        // У матчмейкінгу «Вийти» = перехід у вікно вибору режиму (не в кімнату!)
        if (isMatchmakingMode) {
            if (multiplayerClient && multiplayerClient.socket) {
                multiplayerClient.socket.emit('matchmaking-exit', { roomCode: roomCode });
            }
            // Гра завершена і ми свідомо виходимо — забуваємо код кімнати, щоб
            // splash не кидав нас назад у цю катку при наступному вході
            clearMatchmakingSession();
            window.location.href = 'splash.html';
        } else if (isMultiplayer && roomCode) {
            window.location.href = 'splash.html?mode=multiplayer&code=' + encodeURIComponent(roomCode) + '&host=' + (isHost ? 'true' : 'false');
        } else {
            window.location.href = 'splash.html';
        }
        return;
    }
});
