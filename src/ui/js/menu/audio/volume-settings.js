function loadVolumeSettings() {
            const savedMaster = localStorage.getItem('masterVolume');
            const savedMusic = localStorage.getItem('musicVolume');
            const savedSfx = localStorage.getItem('sfxVolume');

            if (savedMaster !== null) {
                audioManager.setMasterVolume(savedMaster / 100);
                document.getElementById('masterVolume').value = savedMaster;
                document.getElementById('masterVolumeValue').textContent = savedMaster + '%';
            }
            if (savedMusic !== null) {
                audioManager.setMusicVolume(savedMusic / 100);
                document.getElementById('musicVolume').value = savedMusic;
                document.getElementById('musicVolumeValue').textContent = savedMusic + '%';
            }
            if (savedSfx !== null) {
                audioManager.setSfxVolume(savedSfx / 100);
                document.getElementById('sfxVolume').value = savedSfx;
                document.getElementById('sfxVolumeValue').textContent = savedSfx + '%';
            }
        }
;
function saveVolumeSettings() {
            localStorage.setItem('masterVolume', document.getElementById('masterVolume').value);
            localStorage.setItem('musicVolume', document.getElementById('musicVolume').value);
            localStorage.setItem('sfxVolume', document.getElementById('sfxVolume').value);
        }
