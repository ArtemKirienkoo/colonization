let robberTextures = {};
;
(function loadRobberTextures() {
    // Бази — за патерном _audioBases(): відносний '../../' працює в Electron/локально,
    // альтернативні варіанти — на випадок іншого кореня статик-хостингу в хмарі.
    const bases = ['../../assets/textures/markers/', '../assets/textures/markers/', 'assets/textures/markers/', '/assets/textures/markers/'];
    ['purple', 'red', 'blue', 'yellow', 'green'].forEach(color => {
        const img = new Image();
        let bi = 0;
        img.onload = function() { robberTextures[color] = img; if (mapData) renderMap(mapData, canvas, mapHexSize); };
        img.onerror = function() {
            bi++;
            if (bi < bases.length) { img.src = bases[bi] + 'robber-' + color + '.png'; }
            else { console.warn('robber texture failed: ' + color); }
        };
        img.src = bases[0] + 'robber-' + color + '.png';
    });
})();
;
function drawRobberMarker(ctx, cx, cy, hexSize, fallbackDraw) {
    let colorKey = 'purple';
    if (gameState.robber.color && robberTextures[gameState.robber.color]) {
        colorKey = gameState.robber.color;
    }
    const img = robberTextures[colorKey];
    if (img && img.complete && img.naturalWidth > 0) {
        const h = hexSize * 0.8;
        const w = h * (img.naturalWidth / img.naturalHeight);
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = hexSize * 0.12;
        ctx.shadowOffsetY = hexSize * 0.05;
        ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
        ctx.restore();
        return true;
    }
    if (fallbackDraw) fallbackDraw();
    return false;
}
