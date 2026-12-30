function registerMatchmakingQueueHandlers() {
mpClient.socket.on('matchmaking-queued', (data) => {
        console.log('[matchmaking] Requeued for new match:', data);
        const status = document.getElementById('restartVotesStatus');
        if (status) status.textContent = (data && data.message) || 'Пошук нового суперника...';
        // Оновлюємо і окреме вікно пошуку (якщо воно відкрите)
        const mmStatus = document.getElementById('mmSearchStatus');
        if (mmStatus) mmStatus.textContent = (data && data.message) || 'Пошук суперника...';
        const mmQueue = document.getElementById('mmSearchQueue');
        if (mmQueue) mmQueue.textContent = 'Гравців у черзі: ' + ((data && data.queueSize) || 1);
        // Позначаємо себе ✗ у списку
        markMyGameOverStatus('✗', '#e74c3c');
    });
;
mpClient.socket.on('matchmaking-found', (data) => {
        console.log('[matchmaking] Found new opponent (after requeue):', data);
        if (data && data.roomCode) {
            sessionStorage.setItem('matchmakingRoomCode', data.roomCode);
            sessionStorage.setItem('matchmakingPlayerColor', data.yourColor || 'red');
            // Колір потрібен одразу після навігації у нову катку (index.html читає
            // 'myPlayerColor') — без цього новий матч стартував зі СТАРИМ кольором.
            sessionStorage.setItem('myPlayerColor', data.yourColor || 'red');
            if (data.opponent) sessionStorage.setItem('matchmakingOpponent', JSON.stringify(data.opponent));
            onMmMatchFound(data);
        }
    });
}
