let hasVotedRestart = false;
;
function showGameOverOverlay(data) {
    const overlay = document.getElementById('gameOverOverlay');
    if (!overlay) return;
    
    const isWinner = data.winnerId === myPlayerId;
    const icon = document.getElementById('gameOverIcon');
    const title = document.getElementById('gameOverTitle');
    const message = document.getElementById('gameOverMessage');
    
    if (isWinner) {
        icon.textContent = '🏆';
        title.textContent = 'ПЕРЕМОГА!';
        title.style.color = '#f1c40f';
        message.textContent = 'Вітаємо! Ви досягли 10 переможних очок!';
        // Переможна фанфара з файлу (CC0) — граємо тільки переможцю
        audioManager.playVictoryTheme();
    } else {
        icon.textContent = '💀';
        title.textContent = 'ПОРАЗКА';
        title.style.color = '#e74c3c';
        const winner = data.players?.find(p => p.id === data.winnerId);
        const winnerName = winner ? winner.name : 'Інший гравець';
        message.textContent = winnerName + ' досяг 10 переможних очок!';
        // Сумна мелодія поразки «Taps» (U.S. Army Band, public domain) — тільки тому, хто програв
        audioManager.playDefeatTheme();
    }
    
    // Reset voting state
    hasVotedRestart = false;

    // ==== ВІКНО ЗАКІНЧЕННЯ ГРИ В МАТЧМЕЙКІНГУ («грати проти людини») ====
    // Кнопки: «Реванш» (✓ у списку, обидва → нова катка), «Новий суперник» (✗ + пошук), «Вийти».
    if (isMatchmakingMode) {
        const titleEl = document.getElementById('restartVotingTitle');
        if (titleEl) titleEl.textContent = '♻️ РЕВАНШ';
        const newOppBtn = document.getElementById('findNewOpponentBtn');
        if (newOppBtn) {
            newOppBtn.style.display = 'inline-flex';
            newOppBtn.style.alignItems = 'center';
            newOppBtn.disabled = false;
            newOppBtn.style.opacity = '1';
            newOppBtn.style.cursor = 'pointer';
        }
    } else {
        const newOppBtn = document.getElementById('findNewOpponentBtn');
        if (newOppBtn) newOppBtn.style.display = 'none';
    }

    const voteBtn = document.getElementById('voteRestartBtn');
    if (voteBtn) {
        voteBtn.disabled = false;
        voteBtn.style.opacity = '1';
        voteBtn.style.cursor = 'pointer';
        voteBtn.textContent = isMatchmakingMode ? '♻️ Реванш' : 'Зіграти ще раз';
    }
    
    // Initialize votes list with all players
    const votesList = document.getElementById('restartVotesList');
    if (votesList && data.players) {
        votesList.innerHTML = '';
        data.players.forEach(p => {
            const div = document.createElement('div');
            div.style.cssText = 'display: flex; align-items: center; gap: 8px; padding: 6px 10px; background: rgba(255,255,255,0.05); border-radius: 6px; font-size: 0.9em;';
            const isMe = p.id === myPlayerId;
            div.innerHTML = '<span style="color: ' + (isMe ? '#f1c40f' : '#fff') + '; font-weight: ' + (isMe ? 'bold' : 'normal') + ';">' + (isMe ? 'Ви' : p.name) + '</span><span data-mark style="margin-left: auto; color: #666;">⏳</span>';
            div.id = 'restart-vote-' + p.id;
            votesList.appendChild(div);
        });
    }
    
    const status = document.getElementById('restartVotesStatus');
    if (status) {
        status.textContent = 'Голосування: 0/' + (data.players?.length || 0);
    }
    
    // Show overlay
    overlay.style.display = 'flex';
    
    // Block all game interactions
    document.body.classList.add('is-paused');
}
;
function updateRestartVotesUI(data) {
    const votesList = document.getElementById('restartVotesList');
    const status = document.getElementById('restartVotesStatus');
    
    if (votesList && data.players) {
        votesList.innerHTML = '';
        data.players.forEach(p => {
            const hasVoted = data.readyPlayers?.includes(p.id);
            const div = document.createElement('div');
            div.style.cssText = 'display: flex; align-items: center; gap: 8px; padding: 6px 10px; background: rgba(255,255,255,0.05); border-radius: 6px; font-size: 0.9em;';
            const isMe = p.id === myPlayerId;
            div.innerHTML = '<span style="color: ' + (isMe ? '#f1c40f' : '#fff') + '; font-weight: ' + (isMe ? 'bold' : 'normal') + ';">' + (isMe ? 'Ви' : p.name) + '</span><span data-mark style="margin-left: auto; color: ' + (hasVoted ? '#27ae60' : '#666') + ';">' + (hasVoted ? '✅' : '⏳') + '</span>';
            div.id = 'restart-vote-' + p.id;
            votesList.appendChild(div);
        });
    }
    
    if (status) {
        status.textContent = isMatchmakingMode
            ? 'Реванш: ' + data.readyCount + '/' + data.totalPlayers
            : 'Голосування: ' + data.readyCount + '/' + data.totalPlayers;
    }
    
    // If I already voted, disable the button
    const voteBtn = document.getElementById('voteRestartBtn');
    if (hasVotedRestart && voteBtn) {
        voteBtn.disabled = true;
        voteBtn.style.opacity = '0.5';
        voteBtn.style.cursor = 'not-allowed';
        voteBtn.textContent = isMatchmakingMode ? '♻️ Ви підтвердили реванш' : 'Ви проголосували';
    }
}
;
function showGameOverBlocked(data) {
    const overlay = document.getElementById('gameOverOverlay');
    if (!overlay) return;
    
    // Show the overlay if it's not already visible
    overlay.style.display = 'flex';
    document.body.classList.add('is-paused');
    
    // Update message with the name of the player who left
    const message = document.getElementById('gameOverMessage');
    if (message) {
        message.textContent = data.message || 'Гравець вийшов з гри. Рестарт неможливий.';
        message.style.color = '#e74c3c';
    }
    
    // Keep the voting section visible so the list can show who voted (✅),
    // who exited/disconnected (❌) and who has not voted yet (⏳)
    const votingSection = document.getElementById('restartVotingSection');
    if (votingSection) votingSection.style.display = '';
    
    const voteBtn = document.getElementById('voteRestartBtn');
    if (voteBtn) {
        voteBtn.disabled = true;
        voteBtn.style.opacity = '0.5';
        voteBtn.style.cursor = 'not-allowed';
        voteBtn.textContent = isMatchmakingMode ? '♻️ Реванш недоступний' : '🚫 Рестарт недоступний';
    }
    
    // У матчмейкінгу лишаємо кнопку «Новий суперник» активною
    if (isMatchmakingMode) {
        const newOppBtn = document.getElementById('findNewOpponentBtn');
        if (newOppBtn) {
            newOppBtn.style.display = 'inline-flex';
            newOppBtn.style.alignItems = 'center';
            newOppBtn.disabled = false;
            newOppBtn.style.opacity = '1';
            newOppBtn.style.cursor = 'pointer';
        }
    }
    
    // Update the votes list: ❌ for the player who exited/disconnected,
    // ✅ for those who voted for restart before the block, ⏳ for the rest
    const votesList = document.getElementById('restartVotesList');
    if (votesList && data.players) {
        votesList.innerHTML = '';
        data.players.forEach(p => {
            const hasLeft = p.id === data.leftPlayerId;
            const hasVoted = !hasLeft && data.readyPlayers?.includes(p.id);
            const mark = hasLeft ? '❌' : (hasVoted ? '✅' : '⏳');
            const markColor = hasLeft ? '#e74c3c' : (hasVoted ? '#27ae60' : '#666');
            const div = document.createElement('div');
            div.style.cssText = 'display: flex; align-items: center; gap: 8px; padding: 6px 10px; background: rgba(255,255,255,0.05); border-radius: 6px; font-size: 0.9em;';
            const isMe = p.id === myPlayerId;
            div.innerHTML = '<span style="color: ' + (isMe ? '#f1c40f' : '#fff') + '; font-weight: ' + (isMe ? 'bold' : 'normal') + ';">' + (isMe ? 'Ви' : p.name) + '</span><span data-mark style="margin-left: auto; color: ' + markColor + ';">' + mark + '</span>';
            div.id = 'restart-vote-' + p.id;
            votesList.appendChild(div);
        });
    }
    
    const status = document.getElementById('restartVotesStatus');
    if (status) {
        status.textContent = isMatchmakingMode
            ? (data.leftPlayerName || 'Суперник') + ' пішов з гри'
            : '🚫 Рестарт заблоковано';
        status.style.color = '#e74c3c';
    }
}
;
function markMyGameOverStatus(mark, color) {
    if (!myPlayerId) return;
    const row = document.getElementById('restart-vote-' + myPlayerId);
    if (!row) return;
    const span = row.querySelector('span[data-mark]');
    if (span) {
        span.textContent = mark;
        span.style.color = color;
    }
}
