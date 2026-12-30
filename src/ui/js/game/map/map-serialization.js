function getUrlParams() {
    const params = new URLSearchParams(window.location.search);
    return {
        mode: params.get('mode'),
        host: params.get('host') === 'true',
        code: params.get('code')
    };
}
;
function deserializeMap(serializedMap) {
    if (!serializedMap) return null;
    return {
        center: serializedMap.center,
        ring1: serializedMap.ring1,
        ring2: serializedMap.ring2,
        ring3: serializedMap.ring3,
        resources: new Map(Object.entries(serializedMap.resources || {})),
        numbers: new Map(Object.entries(serializedMap.numbers || {})),
        ocean: new Map(Object.entries(serializedMap.ocean || {}))
    };
}
;
function applyMapToClient(serializedMap) {
    let next = deserializeMap(serializedMap);
    if (next) {
        const landKeys = [next.center, ...(next.ring1 || []), ...(next.ring2 || []), ...(next.ring3 || [])].map(hexKey);
        const hasResources = landKeys.some(k => next.resources && next.resources.has(k));
        const hasOcean = !(next.ring3 || []).length || (next.ring3 || []).some(h => next.ocean && next.ocean.has(hexKey(h)));
        if (!hasResources || !hasOcean) next = null;
    }
    if (!next) {
        console.warn('[map] seed від сервера неповний/пошкоджений — генерую локальну карту');
        next = generateMap();
    }
    mapData = next;
    resizeCanvas();
    const hexSize = calculateHexSize();
    mapHexSize = hexSize;
    if (!gameState.robber.hexKey) {
        const desertHex = findDesertHex();
        if (desertHex) {
            gameState.robber.hexKey = hexKey(desertHex);
            gameState.robber.placedBy = null;
        }
    }
    renderMap(mapData, canvas, hexSize);
    return mapData;
}
