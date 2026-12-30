function showMatchmakingOpponentLeft(data) {
    const overlay = document.getElementById('gameOverOverlay');
    if (overlay) overlay.style.display = 'flex';
    document.body.classList.add('is-paused');

    const votesList = document.getElementById('restartVotesList');
    if (votesList && data.players) {
        votesList.innerHTML = '';
        data.players.forEach(p => {
            const div = document.createElement('div');
            div.style.cssText = 'display: flex; align-items: center; gap: 8px; padding: 6px 10px; background: rgba(255,255,255,0.05); border-radius: 6px; font-size: 0.9em;';
            const isMe = p.id === myPlayerId;
            div.innerHTML = '<span style="color: ' + (isMe ? '#f1c40f' : '#fff') + '; font-weight: ' + (isMe ? 'bold' : 'normal') + ';">' + (isMe ? 'Ви' : p.name) + '</span><span style="margin-left: auto; color: #666;">⏳</span>';
            div.id = 'restart-vote-' + p.id;
            votesList.appendChild(div);
        });
        // Додаємо рядок суперника, що пішов (✗)
        const leftName = data.leftPlayerName || 'Суперник';
        const leftDiv = document.createElement('div');
        leftDiv.style.cssText = 'display: flex; align-items: center; gap: 8px; padding: 6px 10px; background: rgba(231,76,60,0.08); border-radius: 6px; font-size: 0.9em;';
        leftDiv.innerHTML = '<span style="color: #e74c3c;">' + leftName + '</span><span style="margin-left: auto; color: #e74c3c; font-weight: bold;">✗</span>';
        votesList.appendChild(leftDiv);
    }

    // Блокуємо реванш (суперника більше немає), лишаємо «новий суперник» і «вийти»
    const voteBtn = document.getElementById('voteRestartBtn');
    if (voteBtn) {
        voteBtn.disabled = true;
        voteBtn.style.opacity = '0.5';
        voteBtn.style.cursor = 'not-allowed';
        voteBtn.textContent = '♻️ Реванш недоступний';
    }
    const newOppBtn = document.getElementById('findNewOpponentBtn');
    if (newOppBtn) {
        newOppBtn.style.display = 'inline-flex';
        newOppBtn.style.alignItems = 'center';
        newOppBtn.disabled = false;
        newOppBtn.style.opacity = '1';
        newOppBtn.style.cursor = 'pointer';
    }
    const status = document.getElementById('restartVotesStatus');
    if (status) {
        status.textContent = (data.leftPlayerName || 'Суперник') + ' пішов шукати нового суперника';
        status.style.color = '#e74c3c';
    }
}
