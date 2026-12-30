try { document.querySelectorAll('input[type="range"]').forEach(paintRange); } catch (e) { /* DOM ще не готовий */ }
;
function saveVolumeSettings() {
    localStorage.setItem('masterVolume', document.getElementById('masterVolume').value);
    localStorage.setItem('musicVolume', document.getElementById('musicVolume').value);
    localStorage.setItem('sfxVolume', document.getElementById('sfxVolume').value);
}
;
function loadVolumeSettings() {
    const savedMaster = localStorage.getItem('masterVolume');
    const savedMusic = localStorage.getItem('musicVolume');
    const savedSfx = localStorage.getItem('sfxVolume');

    if (savedMaster !== null) {
        document.getElementById('masterVolume').value = savedMaster;
        document.getElementById('masterVolumeValue').textContent = savedMaster + '%';
        audioManager.setMasterVolume(savedMaster / 100);
    }
    if (savedMusic !== null) {
        document.getElementById('musicVolume').value = savedMusic;
        document.getElementById('musicVolumeValue').textContent = savedMusic + '%';
        audioManager.setMusicVolume(savedMusic / 100);
    }
    if (savedSfx !== null) {
        document.getElementById('sfxVolume').value = savedSfx;
        document.getElementById('sfxVolumeValue').textContent = savedSfx + '%';
        audioManager.setSfxVolume(savedSfx / 100);
    }
    // Оновлюємо гучність музики після завантаження
    audioManager.updateMusicVolume();
}
;
document.getElementById('masterVolume').addEventListener('input', (e) => {
    const value = e.target.value / 100;
    audioManager.setMasterVolume(value);
    audioManager.updateMusicVolume();
    document.getElementById('masterVolumeValue').textContent = e.target.value + '%';
    saveVolumeSettings();
});
;
document.getElementById('musicVolume').addEventListener('input', (e) => {
    const value = e.target.value / 100;
    audioManager.setMusicVolume(value);
    audioManager.updateMusicVolume();
    document.getElementById('musicVolumeValue').textContent = e.target.value + '%';
    saveVolumeSettings();
});
;
document.getElementById('sfxVolume').addEventListener('input', (e) => {
    const value = e.target.value / 100;
    audioManager.setSfxVolume(value);
    document.getElementById('sfxVolumeValue').textContent = e.target.value + '%';
    saveVolumeSettings();
});
;
document.addEventListener('click', (e) => {
    if (document.getElementById('settingsModal').style.display === 'flex') return;
    if (document.getElementById('volumeModal').style.display === 'flex') return;
    if (!gameMenuPopup.classList.contains('active')) return;
    if (!gameMenuBtn.contains(e.target) && !gameMenuPopup.contains(e.target)) {
        setGameMenuOpen(false);
        setGamePaused(false);
    }
});
;
const observer = new MutationObserver(() => {
    addHoverSounds();
});
;
observer.observe(document.body, { childList: true, subtree: true });
