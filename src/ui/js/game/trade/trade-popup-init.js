document.addEventListener('click', (e) => {
    if (activeTrade && activeTrade.popup && !activeTrade.popup.contains(e.target) && !e.target.closest('.resource-card-item')) {
        closeTradePopup();
    }
});
;
setTimeout(setupResourceCardTradeClicks, 500);
