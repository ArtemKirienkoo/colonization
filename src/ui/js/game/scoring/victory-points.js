function computeBaseVP() { 
    const c = countBuildings(); 
    return c.settlements*VP_SETTLEMENT + c.cities*VP_CITY; 
}
;
function computeDevCardVP() { 
    let v=0; 
    for (const card of gameState.devHand) { 
        const info = getDevCardInfo(card.type); 
        if (card.type.startsWith('vp_') && !card.used) v += info.vp||1; 
    } 
    return v; 
}
;
function countKnights() { 
    // Count UNUSED (unplayed) knight cards in hand.
    // Used knights are NOT counted.
    return gameState.devHand.filter(c => c.type === 'knight' && !c.used).length;
}
;
function getLargestArmyThreshold() {
    // Escalation: after the medal is stolen N times, everyone needs 3 + N knights to hold it.
    // Whoever reaches the threshold first takes the medal, and the next steal will need +1 more.
    return LARGEST_ARMY_THRESHOLD + largestArmyLevel;
}
;
function hasLargestArmy() { 
    // Only the current medal holder gets +2 VP
    if (largestArmyHolder !== myPlayerId) return false;
    return countKnights() >= getLargestArmyThreshold(); 
}
;
function computeVictoryPoints() { 
    let v = computeBaseVP()+computeDevCardVP(); 
    if (hasLargestArmy()) v+=2; 
    if (hasLongestRoad()) v+=2; 
    return v; 
}
;
function syncMyVP() {
    // ЗАБЛОКОВАНО: клієнт не надсилає свої ОП на сервер.
    // Сервер сам рахує ОП і розсилає vp-synced всім гравцям.
    console.warn('[syncMyVP] Blocked — server calculates VP authoritatively');
}
