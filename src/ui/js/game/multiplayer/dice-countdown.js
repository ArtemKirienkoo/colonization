let diceCountdownActive = false;
;
function clearDiceCountdown() {
    if (diceCloseTimer) {
        clearTimeout(diceCloseTimer);
        diceCloseTimer = null;
    }
    diceCountdownActive = false;
    const cd = document.getElementById('dicePhaseCountdown');
    if (cd) cd.style.display = 'none';
    const rollBtn = document.getElementById('rollDiceInitialBtn');
    if (rollBtn) {
        rollBtn.disabled = false;
        rollBtn.style.opacity = '1';
        rollBtn.style.cursor = 'pointer';
    }
}
;
function startDiceCountdown(seconds, onComplete) {
    clearDiceCountdown();
    diceCountdownActive = true;
    const cd = document.getElementById('dicePhaseCountdown');
    const rollBtn = document.getElementById('rollDiceInitialBtn');
    if (rollBtn) {
        rollBtn.disabled = true;
        rollBtn.style.opacity = '0.5';
        rollBtn.style.cursor = 'not-allowed';
    }
    let remaining = Math.max(1, seconds);
    const tick = () => {
        if (!diceCountdownActive) return;
        if (!cd || cd.style.display === 'none') return;
        cd.textContent = 'Вікно закриється через ' + remaining + ' секунд';
        if (remaining > 1) {
            remaining--;
            diceCloseTimer = setTimeout(tick, 1000);
        } else {
            diceCountdownActive = false;
            diceCloseTimer = null;
            const ov = document.getElementById('dicePhaseOverlay');
            if (ov) { ov.style.display = 'none'; ov.style.zIndex = '2500'; }
            if (cd) cd.style.display = 'none';
            if (typeof onComplete === 'function') onComplete();
        }
    };
    if (cd) cd.style.display = 'block';
    tick();
}
