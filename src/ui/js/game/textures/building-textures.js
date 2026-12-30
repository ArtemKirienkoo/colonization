let buildingTextures = { road: {}, house: {}, castle: {} };
;
(function loadBuildingTextures() {
    ['red', 'blue', 'yellow', 'green'].forEach(color => {
        ['road', 'house', 'castle'].forEach(kind => {
            const img = new Image();
            img.src = '../../assets/textures/markers/tex-' + kind + '-' + color + '.png';
            img.onload = function() { buildingTextures[kind][color] = img; if (mapData) renderMap(mapData, canvas, mapHexSize); };
            img.onerror = function() { console.warn('building texture failed: ' + kind + '-' + color); };
        });
    });
})();
