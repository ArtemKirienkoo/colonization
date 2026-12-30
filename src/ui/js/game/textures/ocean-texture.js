let oceanTexture = null;
;
(function loadOceanTexture() {
    const img = new Image();
    img.src = '../../assets/textures/hexs/ocean-0.png';
    img.onload = function() { oceanTexture = img; if (mapData) renderMap(mapData, canvas, mapHexSize); };
    img.onerror = function() { console.warn('ocean texture failed: ' + img.src); };
})();
