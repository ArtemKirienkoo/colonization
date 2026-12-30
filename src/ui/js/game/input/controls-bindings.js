const _diceAreaEl = document.getElementById('diceArea');
;
const _diceSideBtnEl = document.getElementById('diceSideBtn');
;
const syncDiceAreaState = () => {
    const rb = document.getElementById('rollBtn');
    const off = !!(rb && rb.disabled);
    if (_diceAreaEl) _diceAreaEl.classList.toggle('disabled', off);
    if (_diceSideBtnEl) _diceSideBtnEl.disabled = off;
};
;
const _rollBtn = document.getElementById('rollBtn');
;
if (typeof MutationObserver !== 'undefined' && _rollBtn) {
    new MutationObserver(syncDiceAreaState).observe(_rollBtn, { attributes: true, attributeFilter: ['disabled', 'style'] });
}
;
syncDiceAreaState();
;
if (_diceAreaEl) {
    _diceAreaEl.removeAttribute('title');
    _diceAreaEl.style.cursor = 'default';
}
;
if (_diceSideBtnEl) {
    _diceSideBtnEl.addEventListener('click', () => {
        const rb = document.getElementById('rollBtn');
        if (rb && !rb.disabled) rollDice();
    });
}
;
const _devBuyModalEl = document.getElementById('devBuyModal');
;
const _devBuyYesEl = document.getElementById('devBuyYes');
;
const _devBuyNoEl = document.getElementById('devBuyNo');
;
if (_devBuyYesEl) _devBuyYesEl.addEventListener('click', confirmBuyDevCard);
;
if (_devBuyNoEl) _devBuyNoEl.addEventListener('click', () => { if (_devBuyModalEl) _devBuyModalEl.style.display = 'none'; });
;
if (_devBuyModalEl) _devBuyModalEl.addEventListener('click', (e) => { if (e.target === _devBuyModalEl) _devBuyModalEl.style.display = 'none'; });
