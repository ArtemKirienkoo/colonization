function togglePause() {
    const opening = !gameMenuPopup.classList.contains('active');
    setGameMenuOpen(opening);
    setGamePaused(opening);
}
;
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        const volumeModal = document.getElementById('volumeModal');
        const settingsModal = document.getElementById('settingsModal');
        
        // Якщо відкрите вікно гучності - закриваємо його і повертаємось до налаштувань
        if (volumeModal.style.display === 'flex') {
            document.getElementById('backFromVolume').click();
            return;
        }
        
        // Якщо відкриті налаштування - закриваємо їх і повертаємось до попереднього стану
        if (settingsModal.style.display === 'flex') {
            document.getElementById('backFromSettings').click();
            return;
        }
        
        // Escape закриває відкрите ігрове меню або відкриває паузу.
        togglePause();
    }
});
