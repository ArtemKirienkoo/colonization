window.addEventListener('resize', layoutAvatarGrid);
;
document.getElementById('profileBtn').addEventListener('click', () => {
            audioManager.playClickSound();
            updateProfileUI();
            document.getElementById('profileModal').style.display = 'flex';
        });
;
document.getElementById('backFromProfile').addEventListener('click', () => {
            audioManager.playClickSound();
            document.getElementById('profileModal').style.display = 'none';
        });
;
document.getElementById('logoutAccountBtn').addEventListener('click', async () => {
            audioManager.playClickSound();
            const status = document.getElementById('profileStatus');
            const button = document.getElementById('logoutAccountBtn');
            button.disabled = true;
            try {
                const result = await authRequest('auth-logout', {});
                if (!result.success) {
                    status.textContent = result.error || 'Не вдалося вийти з акаунта';
                    return;
                }
                setAccount(null);
                if (authSocket) {
                    authSocket.disconnect();
                    authSocket = null;
                }
                updateProfileUI('Ви вийшли з акаунта');
            } finally {
                button.disabled = false;
            }
        });
;
document.querySelector('#profileModal .profile-avatar').addEventListener('click', () => {
            audioManager.playClickSound();
            openAvatarPicker();
        });
;
document.getElementById('backFromAvatar').addEventListener('click', () => {
            audioManager.playClickSound();
            document.getElementById('avatarModal').style.display = 'none';
            document.getElementById('profileModal').style.display = 'flex';
        });
;
applyAvatarEverywhere();
;
document.getElementById('copyProfileIdBtn').addEventListener('click', () => {
            audioManager.playClickSound();
            navigator.clipboard.writeText(getProfileId()).then(() => {
                const btn = document.getElementById('copyProfileIdBtn');
                btn.textContent = '✓';
                btn.classList.add('copied');
                setTimeout(() => { btn.textContent = ''; btn.classList.remove('copied'); }, 1200);
            }).catch(err => console.error('Failed to copy ID:', err));
        });
