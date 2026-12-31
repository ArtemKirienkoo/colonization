function startDicePhase(data) {
    console.log('startDicePhase викликано, data:', data);

    // Умова: якщо фаза вже завершена, не показуємо вікно кубиків
    // Це вирішує проблему з другим вікном кубиків, яке не потрібно після завершення фази
    if (initialPhase.phase === 'complete' || initialPhase.phase === 'initial-build') {
        console.log('startDicePhase: фаза вже завершена, пропускаємо показ вікна кубиків');
        hideGameLoadingOverlay();
        return;
    }
    // Гра реально стартувала — вікно завантаження підключення прибираємо
    hideGameLoadingOverlay();

    const rollBtn = document.getElementById('rollBtn');
    if (rollBtn) rollBtn.disabled = true;

    // Повторний виклик у ТІЙ САМІЙ активній фазі кубиків (rejoin, delayed
    // request-game-state, повторний re-broadcast): НЕ скидаємо стан і НЕ
    // перестворюємо кнопку — інакше втрачається обробник кліку та вже зроблений
    // кидок. Лише доносимо кидки, що прилетіли з сервера.
    const incomingRolls = (data && Array.isArray(data.diceRolls)) ? data.diceRolls : null;
    if (initialPhase.active && initialPhase.phase === 'dice-roll') {
        console.log('startDicePhase: фаза кубиків вже активна — оновлюємо лише дані кидків');
        if (incomingRolls) {
            for (const item of incomingRolls) {
                if (!initialPhase.diceRolls.has(item.playerId)) {
                    initialPhase.diceRolls.set(item.playerId, item.total);
                }
            }
        }
        // Загальна кількість гравців може прийти свіжою (rejoin/рестарт) —
        // без цього лічильник «Кинуто X / Y» міг залишатися застарілим.
        const playersIn = Array.isArray(data) ? data : (data?.players || null);
        if (Array.isArray(playersIn) && playersIn.length > 0) {
            initialPhase.totalPlayers = playersIn.length;
        }
        myPlayerId = getMyPlayerId() || myPlayerId;
        if (initialPhase.myRoll === null && myPlayerId && initialPhase.diceRolls.has(myPlayerId)) {
            initialPhase.myRoll = initialPhase.diceRolls.get(myPlayerId);
        }
        // ВАЖЛИВО (rejoin): гілка раніше виходила, НЕ показуючи оверлей —
        // вікно кубиків «зникало», поки не приходив наступний кидок суперника.
        const _overlayAgain = document.getElementById('dicePhaseOverlay');
        if (_overlayAgain) _overlayAgain.style.display = 'flex';
        updateDicePhaseUI();
        return;
    }

    initialPhase.active = true;
    initialPhase.phase = 'dice-roll';
    initialPhase.diceRolls = new Map();
    initialPhase.myRoll = null;
    const players = Array.isArray(data) ? data : (data?.players || []);
    initialPhase.totalPlayers = players.length;
    myPlayerId = getMyPlayerId();
    console.log('myPlayerId:', myPlayerId);

    if (incomingRolls) {
        initialPhase.diceRolls = new Map(incomingRolls.map(item => [item.playerId, item.total]));
        if (myPlayerId && initialPhase.diceRolls.has(myPlayerId)) {
            initialPhase.myRoll = initialPhase.diceRolls.get(myPlayerId);
        }
    }

    const overlay = document.getElementById('dicePhaseOverlay');
    const status = document.getElementById('dicePhaseStatus');
    const results = document.getElementById('dicePhaseResults');
    const initialRollBtn = document.getElementById('rollDiceInitialBtn');
    if (!overlay || !status || !results || !initialRollBtn) {
        console.error('startDicePhase: відсутні DOM-елементи вікна кубиків');
        return;
    }

    overlay.style.display = 'flex';
    Dice3D.rest(document.getElementById('initialDiceArea'));
    status.textContent = '🎲 Киньте кубики для визначення черги. Натисніть «Продовжити», щоб здійснити свій кидок.';
    status.style.color = '#f1c40f';
    results.innerHTML = '';

    // Оновлюємо текст кнопки та видаляємо старі обробники клонуванням
    const newBtn = initialRollBtn.cloneNode(true);
    newBtn.textContent = 'Продовжити';
    newBtn.disabled = false;
    newBtn.style.opacity = '1';
    newBtn.style.cursor = 'pointer';
    // Замінюємо стару кнопку на нову (без клонування)
    initialRollBtn.parentNode.replaceChild(newBtn, initialRollBtn);

    // Пункт: клік по ОБЛАСТІ кубиків у початковій фазі БІЛЬШЕ НЕ кидає кубики —
    // кидок здійснюється ТІЛЬКИ кнопкою «Продовжити» (обробник нижче).
    const _initArea = document.getElementById('initialDiceArea');
    if (_initArea) _initArea.style.cursor = 'default';

    // Додаємо обробник кліку
    newBtn.addEventListener('click', function() {
        console.log('Кнопка кидання натиснута');
        if (initialPhase.myRoll !== null) {
            overlay.style.display = 'none';
            showMessage('Ви вже кинули кубики. Очікуйте інших гравців.');
            return;
        }

        status.textContent = '🎲 Кидаємо кубики...';
        status.style.color = '#f1c40f';
        newBtn.disabled = true;
        newBtn.style.opacity = '0.5';
        newBtn.style.cursor = 'not-allowed';

        if (multiplayerClient && isMultiplayer) {
            // Сервер генерує die1/die2/total. Анімацію й піктограми кубиків
            // показуємо з авторитарних даних у onPlayerDiceRolled, бо локальний
            // випадковий кидок НЕ збігався з істинною сумою (особливо з ботом).
            multiplayerClient.rollDiceInitial();
        } else {
            const die1 = Math.floor(Math.random() * 6) + 1;
            const die2 = Math.floor(Math.random() * 6) + 1;
            const total = die1 + die2;
            initialPhase.myRoll = total;
            if (myPlayerId) initialPhase.diceRolls.set(myPlayerId, total);
            const die1El = document.getElementById('initialDie1');
            const die2El = document.getElementById('initialDie2');
            const _initAreaRoll = document.getElementById('initialDiceArea');
            if (die1El && die2El && _initAreaRoll) {
                Dice3D.play(_initAreaRoll, die1, die2, { onDone: function () {
                    die1El.textContent = '⚀⚁⚂⚃⚄⚅'[die1-1];
                    die2El.textContent = '⚀⚁⚂⚃⚄⚅'[die2-1];
                } });
            }
            status.textContent = '✅ Ви кинули кубики!';
            status.style.color = '#27ae60';
            handleMyDiceRoll(total);
        }
    });

    // Rejoin у середині фази: кидок цього гравця вже є на сервері —
    // показуємо вікно зі списком/результатами ОДРАЗУ і блокуємо кнопку,
    // інакше після повернення в катку вікно виглядало «порожнім»
    // або закривалось після першого кліку.
    if (initialPhase.myRoll !== null) {
        newBtn.disabled = true;
        newBtn.style.opacity = '0.5';
        newBtn.style.cursor = 'not-allowed';
    }

    // Оновлюємо список кидків завжди (а не лише коли data.diceRolls є):
    // без цього список гравців/результатів у вікні кубиків не малювався.
    updateDicePhaseUI();

    // Переконуємося, що оверлей видимий
    overlay.style.display = 'flex';
}
;
function handleMyDiceRoll(total) {
    initialPhase.diceRolls.set(myPlayerId, total);
    initialPhase.myRoll = total;
    updateDicePhaseUI();
    
    // Show message that we're waiting for other players
    const status = document.getElementById('dicePhaseStatus');
    if (status && initialPhase.totalPlayers > 1) {
        status.textContent = '✅ Ви кинули кубики! Очікування інших гравців...';
        status.style.color = '#27ae60';
    }
}
;
function updateDicePhaseUI() {
    const status = document.getElementById('dicePhaseStatus');
    const results = document.getElementById('dicePhaseResults');
    const rollBtn = document.getElementById('rollDiceInitialBtn');
    
    // Count how many players have rolled
    const rolledCount = initialPhase.diceRolls.size;
    const totalPlayers = initialPhase.totalPlayers || rolledCount + (initialPhase.myRoll ? 0 : 1);
    status.textContent = `🎲 Кинуто кубики: ${rolledCount} / ${totalPlayers}`;
    
    // Show results
    results.innerHTML = '';
    for (const [playerId, total] of initialPhase.diceRolls) {
        const isMe = playerId === myPlayerId;
        const div = document.createElement('div');
        div.style.cssText = 'padding: 10px; background: rgba(243,156,18,0.15); border: 2px solid #f39c12; border-radius: 8px; font-size: 1.1em;';
        // Отримуємо нік гравця
        let playerName = 'Гравець ' + playerId.slice(0, 4);
        if (multiplayerClient && multiplayerClient.players) {
            const player = multiplayerClient.players.find(p => p.id === playerId);
            if (player && player.name) {
                playerName = player.name;
            }
        }
        const displayName = isMe ? playerName + ' (ви)' : playerName;
        div.innerHTML = `<span style="color: ${isMe ? '#f1c40f' : '#fff'}; font-weight: ${isMe ? 'bold' : 'normal'};">${displayName}: ${total}</span>`;
        results.appendChild(div);
    }
    
    // Disable roll button after rolling
    if (initialPhase.myRoll !== null) {
        rollBtn.disabled = true;
        rollBtn.style.opacity = '0.5';
        rollBtn.style.cursor = 'not-allowed';
    }
    
    // Show waiting message if not all players have rolled
    if (rolledCount < totalPlayers) {
        status.textContent = `⏳ Очікування гравців... (${rolledCount}/${totalPlayers})`;
        status.style.color = '#f1c40f';
    }
}
;
function onPlayerDiceRolled(data) {
    initialPhase.diceRolls.set(data.playerId, data.total);
    initialPhase.totalPlayers = data.totalPlayers;
    const isMine = data.playerId === myPlayerId;
    if (isMine) initialPhase.myRoll = data.total;

    // Кубики показуємо ТІЛЬКИ з авторитарних значень сервера, щоб сума
    // піктограм завжди збігалася з total у списку результатів.
    if (isMine && data.die1 != null && data.die2 != null) {
        const die1El = document.getElementById('initialDie1');
        const die2El = document.getElementById('initialDie2');
        const area = document.getElementById('initialDiceArea');
        const setText = () => {
            if (die1El) die1El.textContent = '⚀⚁⚂⚃⚄⚅'[data.die1 - 1];
            if (die2El) die2El.textContent = '⚀⚁⚂⚃⚄⚅'[data.die2 - 1];
        };
        if (area) Dice3D.play(area, data.die1, data.die2, { onDone: setText });
        else setText();
        const status = document.getElementById('dicePhaseStatus');
        if (status) {
            status.textContent = '✅ Ви кинули кубики! Очікування інших гравців...';
            status.style.color = '#27ae60';
        }
        const rollBtn = document.getElementById('rollDiceInitialBtn');
        if (rollBtn) {
            rollBtn.disabled = true;
            rollBtn.style.opacity = '0.5';
            rollBtn.style.cursor = 'not-allowed';
        }
    }
    updateDicePhaseUI();
    
    // Don't close the overlay here - wait for server to either:
    // 1. Send 'initial-build-start' (no tie) - overlay will be closed in onInitialBuildStart
    // 2. Send 'dice-tie' (tie) - overlay stays open for re-roll
    // Closing prematurely causes the tie re-roll window to disappear!
}
