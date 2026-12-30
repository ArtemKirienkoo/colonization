let devCardTextures = [];
;
(function loadDevCardTextures() {
    for (let i = 0; i < 10; i++) {
        const img = new Image();
        img.src = '../../assets/textures/cards/dev-' + i + '.png';
        img.onload = function() { devCardTextures[i] = img; };
        img.onerror = function() { console.warn('dev texture failed: dev-' + i + '.png'); };
    }
})();
