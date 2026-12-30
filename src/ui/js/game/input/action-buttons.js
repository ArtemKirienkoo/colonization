document.getElementById('tradeBtn').addEventListener('click', () => {
    audioManager.playClickSound();
    openTradeModal();
});
;
document.getElementById('rollBtn').addEventListener('click', rollDice);
;
document.getElementById('buyDevBtn').addEventListener('click', buyDevCard);
