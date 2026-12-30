function resizeCanvas() {
    const area = document.querySelector('.map-area');
    let width, height;
    if (area) {
        // Розмір канвасу = розмір центральної області з картою
        width = area.clientWidth;
        height = area.clientHeight;
    } else {
        const sidebarWidth = 600;
        const gap = 12;
        const maxWidth = window.innerWidth - sidebarWidth - gap;
        height = window.innerHeight;
        width = Math.min(height, maxWidth);
    }
    canvas.width = Math.max(Math.round(width), 320);
    canvas.height = Math.max(Math.round(height), 240);
    canvas.style.width = canvas.width + 'px';
    canvas.style.height = canvas.height + 'px';
}
;
const MAP_SCALE = 0.8;
;
function calculateHexSize() {
    const height = canvas.height;
    const width = canvas.width;
    // Гекс підбирається ТОЧНО під фактичні габарити дошки (центр + 3 кільця),
    // щоб карта займала максимум місця — без великих порожніх полів.
    const src = mapData || (typeof data !== 'undefined' ? data : null);
    if (src && src.center && Array.isArray(src.ring3)) {
        const all = [src.center, ...src.ring1, ...src.ring2, ...src.ring3];
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const h of all) {
            const p = hexToPixel(h, 1);
            if (p.x < minX) minX = p.x;
            if (p.x > maxX) maxX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.y > maxY) maxY = p.y;
        }
        // +1.5 гекса до габаритів: мінімальний запас — карта максимально велика
        const wFactor = (maxX - minX) + 1.5;
        const hFactor = (maxY - minY) + 1.5;
        const margin = 6; // невелике «повітря» по краях
        return Math.min((width - margin) / wFactor, (height - margin) / hFactor) * MAP_SCALE;
    }
    // Фолбек, поки карта ще не згенерована
    const heightRatio = 11.5; 
    const widthRatio = 14.0;
    let hexSize = Math.min(height / heightRatio, width / widthRatio);
    return hexSize * MAP_SCALE;
}
;
function scaleCanvasContext() {
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
}
