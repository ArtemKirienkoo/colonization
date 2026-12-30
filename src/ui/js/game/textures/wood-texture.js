let woodTextureImg = null;
;
(function loadWoodTexture() {
    const img = new Image();
    img.src = '../../assets/textures/menu/ecdd628b-f01f-4f17-89c9-8748d9ff842a.png';
    img.onload = function() { woodTextureImg = img; if (mapData) renderMap(mapData, canvas, mapHexSize); };
    img.onerror = function() { console.warn('[BG] wooden table texture failed to load:', img.src); };
})();
