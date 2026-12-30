function registerMatchmakingDiceHandlers() {
mpClient.socket.on('start-dice-phase', (data) => {
        console.log('[matchmaking] start-dice-phase received:', data);
        startDicePhase(data);
    });
;
mpClient.socket.on('player-dice-rolled', (data) => {
        console.log('[matchmaking] player-dice-rolled:', data);
        onPlayerDiceRolled(data);
    });
;
mpClient.socket.on('dice-tie', (data) => {
        console.log('[matchmaking] dice-tie:', data);

        const tiedPlayers = data.players || [];
        const isTied = tiedPlayers.includes(myPlayerId);

        if (isTied) {
            initialPhase.myRoll = null;
            // Скасовуємо відлік закриття вікна, якщо він уже йшов (перестраховка)
            clearDiceCountdown();
            for (const pid of tiedPlayers) {
                initialPhase.diceRolls.delete(pid);
            }
            const overlay = document.getElementById('dicePhaseOverlay');
            if (overlay) overlay.style.display = 'flex';
            const rollBtn = document.getElementById('rollDiceInitialBtn');
            if (rollBtn) {
                rollBtn.disabled = false;
                rollBtn.style.opacity = '1';
                rollBtn.style.cursor = 'pointer';
            }
            Dice3D.rest(document.getElementById('initialDiceArea'));
            const die1El = document.getElementById('initialDie1');
            const die2El = document.getElementById('initialDie2');
            if (die1El && die2El) {
                die1El.textContent = '⚀';
                die2El.textContent = '⚀';
            }
            const results = document.getElementById('dicePhaseResults');
            if (results) results.innerHTML = '';
            const status = document.getElementById('dicePhaseStatus');
            if (status) {
                status.textContent = '🎲 Нічия! Киньте кубики знову';
                status.style.color = '#f1c40f';
            }
        } else {
            updateDicePhaseUI();
        }
    });
;
mpClient.socket.on('regular-dice-rolled', (data) => {
        console.log('[matchmaking] regular-dice-rolled:', data);
        const d1 = document.getElementById('die1');
        const d2 = document.getElementById('die2');
        if (d1 && d2) {
            audioManager.playDiceSound();
            Dice3D.play(document.getElementById('diceArea'), data.die1, data.die2, {
                onDone: function () {
                    d1.innerHTML = '<span class="die-value">' + '⚀⚁⚂⚃⚄⚅'[data.die1-1] + '</span>';
                    d2.innerHTML = '<span class="die-value">' + '⚀⚁⚂⚃⚄⚅'[data.die2-1] + '</span>';
                    document.getElementById('total').textContent = 'Сума: ' + data.total;
                    flushPendingResourceCollection();
                }
            });
        } else {
            flushPendingResourceCollection();
        }
    });
}
