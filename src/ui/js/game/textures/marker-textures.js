let markerTextures = {};
;
(function loadMarkerTextures() {
    ['road', 'settlement', 'castle'].forEach(k => {
        const img = new Image();
        img.src = '../../assets/textures/markers/marker-' + k + '.png';
        img.onload = function() { markerTextures[k] = img; if (mapData) renderMap(mapData, canvas, mapHexSize); };
        img.onerror = function() { console.warn('marker texture failed: ' + k); };
    });
})();
