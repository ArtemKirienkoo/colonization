const PORT_TEX_HEX_W = 303, PORT_TEX_HEX_H = 342, PORT_TEX_PAD = 35;
;
const portTextures = new Map();
;
(function loadPortTextures() {
    const bases = ['any','wood','brick','geese','water','stone'];
    const pairs = ['n-ne','ne-se','se-s','s-sw','sw-nw','nw-n'];
    bases.forEach(base => pairs.forEach(pair => {
        const img = new Image();
        const key = base + '-' + pair;
        img.src = '../../assets/textures/hexs/ports/' + key + '.png';
        img.onload = function() { portTextures.set(key, img); if (mapData) renderMap(mapData, canvas, mapHexSize); };
        img.onerror = function() { console.warn('port texture failed: ' + key + '.png'); };
    }));
})();
;
function portPairSuffix(portCorners) {
    if (!Array.isArray(portCorners) || portCorners.length < 2) return null;
    const s = [...portCorners].sort((a,b)=>a-b);
    const m = {'0,1':'ne-se','1,2':'se-s','2,3':'s-sw','3,4':'sw-nw','4,5':'nw-n','0,5':'n-ne'};
    return m[s[0]+','+s[1]] || null;
}
