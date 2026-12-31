function registerDiceResourceHandlers(client) {
    client.onRegularDiceRolled((data) => {
        console.log('Regular dice rolled:', data);
        // Знімаємо стан ресурсів ДО кидка: пізніше дельта рахується саме від нього,
        // щоб вікно «Отримано ресурси!» не губилось через resources-synced.
        preRollResources = { ...gameState.resourceCards };
        diceAnimDone = false;
        const d1 = document.getElementById('die1');
        const d2 = document.getElementById('die2');
        const onRollShown = () => {
            diceAnimDone = true;
            // При сумі 7 сервер чекає place-robber і блокує всі дії.
            // У мультиплеєрі раніше ніхто не вмикав robberMode — через це
            // розбійника не можна було поставити і хід зависав.
            if (data && data.total === 7 && data.playerId === myPlayerId && !robberMode) {
                handleSevenRolled();
            }
            flushPendingResourceCollection();
        };
        if (d1 && d2) {
            audioManager.playDiceSound();
            Dice3D.play(document.getElementById('diceArea'), data.die1, data.die2, {
                onDone: function () {
                    d1.innerHTML = '<span class="die-value">' + '⚀⚁⚂⚃⚄⚅'[data.die1-1] + '</span>';
                    d2.innerHTML = '<span class="die-value">' + '⚀⚁⚂⚃⚄⚅'[data.die2-1] + '</span>';
                    document.getElementById('total').textContent = 'Сума: ' + data.total;
                    onRollShown();
                }
            });
        } else {
            onRollShown();
        }
    });
    client.onCollectResources((data) => {
        console.log('Collect resources (deferred until dice animation ends):', data);
        pendingResourceCollection = data;
        if (pendingResourceTimer) clearTimeout(pendingResourceTimer);
        // Якщо анімація кубиків уже закінчилась — показуємо майже одразу.
        pendingResourceTimer = setTimeout(flushPendingResourceCollection, diceAnimDone ? 120 : 2500);
    });
    client.onResourceStolen((data) => {
        console.log('Resource stolen:', data);
        if (data.success && data.resource) {
            if (data.toPlayerId === myPlayerId) {
                gameState.resourceCards[data.resource]++;
                showMessage('🎉 Ви вкрали ' + RESOURCES[data.resource].name + '!');
            } else if (data.fromPlayerId === myPlayerId) {
                gameState.resourceCards[data.resource]--;
                showMessage('😢 У вас вкрали ' + RESOURCES[data.resource].name + '!');
            }
            updateResourceCardsDisplay();
        } else {
            if (data.toPlayerId === myPlayerId) {
                if (!data.hasEnoughCards) {
                    showMessage('🎲 Розбійник розміщено, але у гравця менше 7 карт');
                } else {
                    showMessage('🎲 Розбійник розміщено, але у гравця немає ресурсів для крадіжки');
                }
            }
        }
    });
    client.onResourcesSynced((data) => {
        console.log('Resources synced:', data);
        if (data && (data.source === 'rejoin' || data.source === 'request-game-state')) {
            if (pendingResourceTimer) {
                clearTimeout(pendingResourceTimer);
                pendingResourceTimer = null;
            }
            pendingResourceCollection = null;
            pendingServerResources = null;
        } else if (pendingResourceCollection) {
            pendingServerResources = (data && data.resources) || null;
            return;
        }
        pendingServerResources = null;
        if (data && data.resources && data.resources[myPlayerId]) {
            // Якщо collect-resources ще не прийшов/не показався, але ресурси вже
            // нараховані синком — показуємо повідомлення з дельти від preRollResources.
            if (!pendingResourceCollection && preRollResources) {
                const next = data.resources[myPlayerId];
                const collected = [];
                for (const [res, newCount] of Object.entries(next)) {
                    const gained = (newCount || 0) - ((preRollResources[res] || 0));
                    if (gained > 0) {
                        for (let i = 0; i < gained; i++) collected.push({ type: res, icon: RESOURCES[res].icon, name: RESOURCES[res].name });
                    }
                }
                if (collected.length > 0) {
                    preRollResources = null;
                    gameState.resourceCards = { ...next };
                    updateResourceCardsDisplay();
                    showResourceNotification(collected);
                    return;
                }
            }
            gameState.resourceCards = { ...data.resources[myPlayerId] };
            updateResourceCardsDisplay();
        }
    });
    client.onBankTradeCompleted((data) => {
        if (!data || !RESOURCES[data.fromResource] || !RESOURCES[data.toResource]) return;
        showMessage('🔄 Обмін ' + data.ratio + ':1 виконано: ' +
            RESOURCES[data.fromResource].name + ' → ' + RESOURCES[data.toResource].name);
    });
    client.onDiceTie((data) => {
        console.log('Dice tie:', data);
        const tiedPlayers = data.players || [];
        const isTied = tiedPlayers.includes(myPlayerId);
        if (isTied) {
            initialPhase.myRoll = null;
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
            showMessage('Очікування перекидання кубиків гравцями з ничиєю...');
            updateDicePhaseUI();
        }
    });
}
