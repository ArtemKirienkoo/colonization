function getBestTradeRatio(resourceType) {
    let bestRatio = 4, has3to1 = false, has2to1 = false;
    if (mapData && vertexGeom) {
        for (const [vk, building] of gameState.settlements) {
            if (isMultiplayer && building.playerId !== myPlayerId) continue;
            const vert = vertexGeom.get(vk);
            if (!vert) continue;
            for (const h of vert.hexes) {
                const hk = hexKey(h), oi = mapData.ocean.get(hk);
                if (oi && (oi.type === 'port3' || oi.type === 'port2') && oi.portCorners && vert.pos) {
                    const hp = hexToPixel(h, mapHexSize), corn = hexCorners(hp.x, hp.y, mapHexSize);
                    for (const ci of oi.portCorners) {
                        if (Math.sqrt((vert.pos.x - corn[ci].x) ** 2 + (vert.pos.y - corn[ci].y) ** 2) < mapHexSize * 0.15) {
                            if (oi.type === 'port3') has3to1 = true;
                            if (oi.type === 'port2' && oi.resource === resourceType) has2to1 = true;
                            break;
                        }
                    }
                }
            }
        }
    }
    if (has2to1) bestRatio = 2; else if (has3to1) bestRatio = 3;
    return bestRatio;
}
;
let activeTrade = null;
;
function closeTradePopup() {
    if (activeTrade && activeTrade.popup) activeTrade.popup.remove();
    activeTrade = null;
}
;
function openTradePopup(resourceType, anchorEl) {
    if (robberMode) {
        showMessage('Спочатку розмістіть розбійника!');
        return;
    }
    if (isMultiplayer && typeof canPerformMultiplayerActions === 'function' && !canPerformMultiplayerActions()) {
        showMessage(isMyTurn && !canPerformActions ? 'Спочатку киньте кубики!' : 'Зараз не ваш хід!'); return;
    }
    closeTradePopup();
    const ratio = getBestTradeRatio(resourceType);
    const popup = document.createElement('div');
    popup.className = 'trade-popup';
    renderTradeRatioButton(popup, resourceType, ratio);
    anchorEl.appendChild(popup);
    activeTrade = { fromResource: resourceType, ratio, popup, anchor: anchorEl, awaitingTarget: false };
}
;
function renderTradeRatioButton(popup, resourceType, ratio) {
    popup.innerHTML = '';
    const btn = document.createElement('button');
    btn.className = 'tp-btn';
    btn.textContent = 'Обмін ' + ratio + ':1';
    btn.title = 'Обмін ' + ratio + ':1';
    btn.setAttribute('aria-label', 'Обмін ' + ratio + ':1');
    btn.addEventListener('click', (e) => {
        // Зупиняємо спливання, щоб document-слухач "закриття поза попапом"
        // не закрив щойно перемальований попап цим самим кліком.
        e.stopPropagation();
        // Перевірка ресурсів ДО переходу в режим очікування цілі:
        // якщо не вистачає — повідомлення і попап залишається у початковому стані
        if ((gameState.resourceCards[resourceType] || 0) < ratio) {
            showMessage('Недостатньо ресурсів!');
            return;
        }
        // Кнопка "Обмін" змінюється на "Відмінити"; ціль обирається кліком
        // по картках ресурсів знизу екрана (setupResourceCardTradeClicks)
        popup.innerHTML = '';
        const cancelBtn = document.createElement('button');
        cancelBtn.className = 'tp-btn cancel';
        cancelBtn.textContent = 'Відмінити';
        cancelBtn.title = 'Відмінити обмін';
        cancelBtn.setAttribute('aria-label', 'Відмінити обмін');
        cancelBtn.addEventListener('click', closeTradePopup);
        popup.appendChild(cancelBtn);
        activeTrade.awaitingTarget = true;
        activeTrade.ratio = ratio;
        showMessage('Оберіть карту ресурсу, який хочете отримати (' + ratio + ' → 1)');
    });
    popup.appendChild(btn);
}
;
function setupResourceCardTradeClicks() {
    ['wood', 'brick', 'geese', 'water', 'stone'].forEach(rt => {
        const card = document.querySelector('.resource-card-item.' + rt + '-card');
        if (card) {
            card.style.cursor = 'pointer';
            card.title = 'Натисніть для обміну';
            card.addEventListener('click', (e) => {
                e.stopPropagation();
                // Попап позиціюється відносно самої картки ресурсу, а не блоку картки з лічильником.
                const anchor = card;
                // Повторний клік по тій самій картці = скасувати (закрити попап)
                if (activeTrade && activeTrade.anchor === anchor) { closeTradePopup(); return; }
                // Режим очікування цілі: клік по ІНШІЙ картці ресурсу внизу
                // екрана = вибір ресурсу, який отримуємо. Виконуємо обмін.
                if (activeTrade && activeTrade.awaitingTarget) {
                    if (rt === activeTrade.fromResource) {
                        // Обмін "сам у себе" неможливий — трактуємо як скасування
                        closeTradePopup();
                        return;
                    }
                    const trade = activeTrade;
                    if ((gameState.resourceCards[trade.fromResource] || 0) >= trade.ratio) {
                        if (multiplayerClient && isMultiplayer) {
                            multiplayerClient.sendGameAction('bank-trade', {
                                fromResource: trade.fromResource,
                                toResource: rt
                            });
                        } else {
                            gameState.resourceCards[trade.fromResource] -= trade.ratio;
                            gameState.resourceCards[rt] += 1;
                            updateResourceCardsDisplay();
                            showMessage('🔄 Обмін ' + trade.ratio + ':1 виконано: ' + RESOURCES[trade.fromResource].name + ' → ' + RESOURCES[rt].name);
                        }
                    } else {
                        showMessage('Недостатньо ресурсів!');
                    }
                    closeTradePopup();
                    return;
                }
                openTradePopup(rt, anchor);
            });
        }
    });
}
