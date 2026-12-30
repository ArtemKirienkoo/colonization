function getTurnPanelPlayerInfo(playerId) {
    // Соло-режим: єдиний гравець — «Ви» з кольором, обраним у меню
    if (!isMultiplayer && (playerId === myPlayerId || playerId === 'me')) {
        return { name: 'Ви', color: myPlayerColor || 'red', avatar: null };
    }
    const p = multiplayerClient && Array.isArray(multiplayerClient.players)
        ? multiplayerClient.players.find(pl => pl.id === playerId)
        : null;
    if (p) {
        return { name: p.name || ('Гравець ' + String(playerId).slice(0, 4)), color: p.color || 'red', avatar: (typeof p.avatar === 'number') ? p.avatar : null };
    }
    if (playerId === myPlayerId && myPlayerColor) {
        return { name: 'Ви', color: myPlayerColor, avatar: null };
    }
    return { name: 'Гравець ' + String(playerId || '?').slice(0, 4), color: 'red', avatar: null };
}
;
function getTurnPanelVP(playerId) {
    if (playerId === myPlayerId || (!isMultiplayer && playerId === 'me')) {
        try { return computeVictoryPoints(); } catch (e) { return 0; }
    }
    return playerVPs.get(playerId) || 0;
}
;
function getTurnPanelActivePlayerId() {
    if (initialPhase.active && initialPhase.phase === 'initial-build') {
        const cur = initialPhase.buildOrder[initialPhase.currentIndex];
        if (cur && cur.playerId) return cur.playerId;
        if (!isMultiplayer) return 'me';
    }
    if (!isMultiplayer) return 'me';
    return currentTurnPlayerId || null;
}
;
function updateTurnOrderPanel() {
    const panel = document.getElementById('turnOrderPanel');
    const list = document.getElementById('turnOrderList');
    if (!panel || !list) return;

    // Порядок — такий самий, як у списку після кидання кубиків (buildOrder),
    // а якщо його ще немає — порядок звичайних ходів
    let order = [];
    if (Array.isArray(initialPhase.buildOrder) && initialPhase.buildOrder.length > 0) {
        order = initialPhase.buildOrder.map(p => p.playerId);
    } else if (Array.isArray(turnOrder) && turnOrder.length > 0) {
        order = turnOrder.slice();
    }

    if (!isMultiplayer) {
        // Соло-режим: панель з однією карточкою поточного гравця
        order = ['me'];
    } else if (order.length === 0) {
        panel.style.display = 'none';
        return;
    }
    panel.style.display = 'flex';

    const activeId = getTurnPanelActivePlayerId();

    list.innerHTML = '';
    order.forEach(pid => {
        const info = getTurnPanelPlayerInfo(pid);
        const pc = getPlayerColor(info.color);
        const isActive = pid === activeId;

        // Картка гравця — фон із знаком гравця (player-signs)
        const item = document.createElement('div');
        item.className = 'turn-order-item' + (isActive ? ' active-turn' : '');
        // Флажок із двох шарів (пункти 2 і 4): емблема — без спотворень, банер — тягнеться.
        // URL-и кладемо в CSS-змінні --flag-emblem/--flag-banner (шари ::before/::after).
        const _signIdx = signIndexForColor(info.color);
        item.style.setProperty('--flag-emblem', 'url("../../assets/textures/menu/player-signs/sign-player-' + _signIdx + '-emblem.png")');
        item.style.setProperty('--flag-banner', 'url("../../assets/textures/menu/player-signs/sign-player-' + _signIdx + '-banner.png")');
        item.style.position = 'relative';

        // Аватар: круг над флажком (зліва). Якщо є іконка профілю — на весь слот.
        const avatar = document.createElement('div');
        avatar.className = 'turn-order-avatar-sign';
        const _myId = (typeof myPlayerId !== 'undefined' && myPlayerId) ? myPlayerId : null;
        const isMyCard = (pid === 'me') || (_myId && pid === _myId);
        // Той самий ключ і набір іконок, що й у профілі (splash.html): icon-0..icon-19
        let avIdx = parseInt(localStorage.getItem('avatarIcon'), 10);
        if (!Number.isInteger(avIdx) || avIdx < 0 || avIdx > 19) avIdx = 0;
        const foreignIdx = (typeof info.avatar === 'number' && info.avatar >= 0 && info.avatar <= 19) ? info.avatar : null;
        const useIdx = isMyCard ? avIdx : foreignIdx;
        if (useIdx !== null) {
            // Іконка профілю = сама іконка (без кружка), на весь слот аватара
            avatar.classList.add('has-icon');
            avatar.style.backgroundImage =
                'url("../../assets/textures/player-icons/icon-' + useIdx + '.png")';
            avatar.style.backgroundSize = '100% 100%';
            avatar.style.backgroundPosition = 'center';
            avatar.style.backgroundRepeat = 'no-repeat';
        } else {
            avatar.style.background = 'linear-gradient(135deg, ' + pc.primary + ', ' + pc.secondary + ')';
            avatar.innerHTML =
                '<svg viewBox="0 0 24 24" aria-hidden="true">' +
                '<circle cx="12" cy="7.2" r="4.1" fill="#ffffff"/>' +
                '<path d="M12 12.6c-4.8 0-8.3 3-8.3 7.3 0 .9.7 1.6 1.6 1.6h13.4c.9 0 1.6-.7 1.6-1.6 0-4.3-3.5-7.3-8.3-7.3z" fill="#ffffff"/>' +
                '</svg>';
        }

        // Підпис: нік — на банері по центру висоти (пункт 2), кількість ПО —
        // прям на правій стороні флажка (пункт 4). textContent — безпечно для нікнеймів.
        const label = document.createElement('div');
        label.className = 'turn-order-label';

        const nameSpan = document.createElement('span');
        nameSpan.className = 'turn-order-name';
        nameSpan.textContent = info.name;

        const vpSpan = document.createElement('span');
        vpSpan.className = 'turn-order-vp';
        // П.12: допис «ПО» біля числа («7 ПО»), а не голе число
        vpSpan.textContent = getTurnPanelVP(pid) + ' ПО';

        label.appendChild(nameSpan);

        item.appendChild(avatar);
        item.appendChild(label);
        item.appendChild(vpSpan);
        list.appendChild(item);
    });
}
