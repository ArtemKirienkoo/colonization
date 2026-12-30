function updateBuildStats() {
    const c = countBuildings();
    const vp = computeVictoryPoints();
    const se = document.getElementById('stat-settlements');
    const ce = document.getElementById('stat-cities');
    const re = document.getElementById('stat-roads');
    const ve = document.getElementById('stat-vp');
    
    if (se) { 
        se.textContent = c.settlements + '/' + MAX_SETTLEMENTS; 
        se.parentElement.classList.toggle('depleted', c.settlements >= MAX_SETTLEMENTS); 
    }
    if (ce) { 
        ce.textContent = c.cities + '/' + MAX_CITIES; 
        ce.parentElement.classList.toggle('depleted', c.cities >= MAX_CITIES); 
    }
    if (re) { 
        re.textContent = c.roads + '/' + MAX_ROADS; 
        re.parentElement.classList.toggle('depleted', c.roads >= MAX_ROADS); 
    }
    if (ve) ve.textContent = vp;
    
    document.getElementById('army-count').textContent = countKnights();
    document.getElementById('road-count').textContent = computeLongestRoadLength();
    
    // ВІЗУАЛЬНИЙ ПОРІГ: використовуємо СЕРВЕР-авторитетний поріг у мультиплеєрі,
    // щоб число оновлювалось відповідно до поточного володаря медалі.
    // Приклад: якщо гравець має 3 лицарі як володар, іншим потрібно 4 — і трекінг показує 4.
    const armyThreshold = (isMultiplayer && serverArmyThreshold !== null) ? serverArmyThreshold : getLargestArmyThreshold();
    const roadThreshold = (isMultiplayer && serverRoadThreshold !== null) ? serverRoadThreshold : getLongestRoadThreshold();
    
    // Чи я поточний володар медалі
    const isArmyHolder = hasLargestArmy();
    const isRoadHolder = hasLongestRoad();
    
    const armyThresholdEl = document.getElementById('army-threshold');
    if (armyThresholdEl) {
        // Для власника медалі показуємо ЙОГО власну кількість (5/5), а не поріг для суперників (5/6)
        armyThresholdEl.textContent = isArmyHolder ? countKnights() : armyThreshold;
        // Число завжди залишається білим (без червоного підсвічування)
        armyThresholdEl.classList.remove('escalated');
    }
    const roadThresholdEl = document.getElementById('road-threshold');
    if (roadThresholdEl) {
        // Для власника медалі показуємо ЙОГО власну кількість (5/5), а не поріг для суперників (5/6)
        roadThresholdEl.textContent = isRoadHolder ? computeLongestRoadLength() : roadThreshold;
        // Число завжди залишається білим (без червоного підсвічування)
        roadThresholdEl.classList.remove('escalated');
    }
    
    const armyMedal = document.getElementById('medal-army');
    const roadMedal = document.getElementById('medal-road');
    armyMedal.classList.toggle('active-army', isArmyHolder);
    roadMedal.classList.toggle('active-road', isRoadHolder);
    // Підсвічуємо всю медаль при ескалації ТІЛЬКИ для власника медалі
    armyMedal.classList.toggle('escalated-army', isArmyHolder && armyThreshold > LARGEST_ARMY_THRESHOLD);
    roadMedal.classList.toggle('escalated-road', isRoadHolder && roadThreshold > LONGEST_ROAD_THRESHOLD);
}
;
function updateResourceCardsDisplay() { 
    const e = id => document.getElementById(id);
    e('res-wood').textContent = gameState.resourceCards.wood; 
    e('res-brick').textContent = gameState.resourceCards.brick; 
    e('res-geese').textContent = gameState.resourceCards.geese; 
    e('res-water').textContent = gameState.resourceCards.water; 
    e('res-stone').textContent = gameState.resourceCards.stone; 
    updateDevHandDisplay(); 
}
;
const DEV_CARD_TEX_MAP = { knight:1, roads:2, plenty:3, vp_market:4, vp_university:5, vp_library:6, vp_townhall:7, vp_cathedral:8, monopoly:9 };
;
function updateDevHandDisplay() {
    const hand = document.getElementById('devHand'); hand.innerHTML = '';
    const deckCount = isMultiplayer ? devDeckRemaining : gameState.devDeck.length;
    const deckCountEl = document.getElementById('devDeckCount');
    if (deckCountEl) deckCountEl.textContent = deckCount;
    const buyBtn = document.getElementById('buyDevBtn'), cards = gameState.resourceCards;
    const canBuy = cards.stone>=1 && cards.geese>=1 && cards.water>=1 && gameState.devDeck.length>0;
    buyBtn.classList.toggle('disabled', !canBuy);
    buyBtn.classList.toggle('enabled', canBuy);
    let visibleCards = 0;
    for (let i = 0; i < gameState.devHand.length; i++) {
        const card = gameState.devHand[i];
        // Використана карта повністю ЗНИКАЄ з панелі (не сіріє)
        if (card.used) continue;
        visibleCards++;
        const info = getDevCardInfo(card.type);
        const div = document.createElement('div');
        div.className = 'dev-card-item dev-card-textured '+info.cls;
        const texIdx = DEV_CARD_TEX_MAP[card.type];
        const tex = (texIdx != null) ? devCardTextures[texIdx] : null;
        if (tex && tex.complete && tex.naturalWidth > 0) {
            div.style.backgroundImage = "url('../../assets/textures/cards/dev-" + texIdx + ".png')";
            div.style.backgroundSize = '100% 100%'; // повна текстура, без обрізання (cover)
            div.style.backgroundPosition = 'center';
        }
        // Пункт 5: тільки ТЕКСТУРКА карти — без емодзі-іконки і без написів
        div.innerHTML = '';
        div.addEventListener('click', () => confirmActivateDevCard(i));
        hand.appendChild(div);
    }
    // Заглушка «нема карт» — показуємо, коли рука порожня або всі карти використані
    const hasCards = visibleCards > 0;
    const emptyEl = document.getElementById('devHandEmpty');
    if (emptyEl) emptyEl.style.display = hasCards ? 'none' : 'flex';
    hand.style.display = hasCards ? 'flex' : 'none';
}
;
function updateAllUI() { updateResourceCardsDisplay(); updateBuildStats(); updateDevHandDisplay(); }
