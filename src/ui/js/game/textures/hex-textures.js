let hexTextures = [];
;
(function loadHexTextures() {
    const srcs = {
        wood:   '../../assets/textures/hexs/land-0.png',
        brick:  '../../assets/textures/hexs/land-1.png',
        geese:  '../../assets/textures/hexs/land-2.png',
        water:  '../../assets/textures/hexs/land-3.png',
        stone:  '../../assets/textures/hexs/land-4.png',
        desert: '../../assets/textures/hexs/hex-5.png'
    };
    const order = ['wood', 'brick', 'geese', 'water', 'stone', 'desert'];
    order.forEach((t, i) => {
        const img = new Image();
        img.src = srcs[t];
        img.onload = function() { hexTextures[i] = img; if (mapData) renderMap(mapData, canvas, mapHexSize); };
        img.onerror = function() { console.warn('hex texture failed: ' + srcs[t]); };
    });
})();
;
if (document.fonts && document.fonts.load) {
    document.fonts.load("16px Forum").then(function() {
        if (typeof mapData !== 'undefined' && mapData) renderMap(mapData, canvas, mapHexSize);
    }).catch(function() {});
}
