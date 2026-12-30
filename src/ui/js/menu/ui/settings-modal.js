document.getElementById('settingsBtn').addEventListener('click', () => {
            audioManager.playClickSound();
            document.getElementById('settingsModal').style.display = 'flex';
        });
;
document.getElementById('backFromSettings').addEventListener('click', () => {
            audioManager.playClickSound();
            document.getElementById('settingsModal').style.display = 'none';
        });
;
document.getElementById('volumeBtn').addEventListener('click', () => {
            audioManager.playClickSound();
            document.getElementById('settingsModal').style.display = 'none';
            document.getElementById('volumeModal').style.display = 'flex';
        });
;
document.getElementById('backFromVolume').addEventListener('click', () => {
            audioManager.playClickSound();
            document.getElementById('volumeModal').style.display = 'none';
            document.getElementById('settingsModal').style.display = 'flex';
        });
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
            audioManager.updateMusicVolume();
            document.getElementById('sfxVolumeValue').textContent = e.target.value + '%';
            saveVolumeSettings();
        });
