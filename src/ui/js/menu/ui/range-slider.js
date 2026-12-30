function paintRange(el) {
            if (!el || el.type !== 'range') return;
            const min = parseFloat(el.min) || 0;
            const max = isNaN(parseFloat(el.max)) ? 100 : parseFloat(el.max);
            const v = (parseFloat(el.value) - min) / ((max - min) || 100) * 100;
            const p = Math.max(0, Math.min(100, isFinite(v) ? v : 0));
            el.style.background = `linear-gradient(to right, #f6e2a0 0%, #e9c76f ${p * 0.6}%, #c8973a ${p}%, #4a2f18 ${p}%, #2b1a0c 100%)`;
        }
;
document.addEventListener('input', e => {
            if (e.target && e.target.type === 'range') paintRange(e.target);
        });
;
document.querySelectorAll('input[type="range"]').forEach(paintRange);
