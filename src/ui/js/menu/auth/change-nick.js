document.getElementById('editNickBtn').addEventListener('click', () => {
            audioManager.playClickSound();
            document.getElementById('editNickError').textContent = '';
            document.getElementById('editNickInput').value = getProfileNick();
            document.getElementById('editNickModal').style.display = 'flex';
            document.getElementById('editNickInput').focus();
        });
;
document.getElementById('backFromEditNick').addEventListener('click', () => {
            audioManager.playClickSound();
            document.getElementById('editNickModal').style.display = 'none';
        });
;
async function doChangeNick() {
            audioManager.playClickSound();
            const newNick = document.getElementById('editNickInput').value.trim();
            const errEl = document.getElementById('editNickError');
            if (!newNick) { errEl.textContent = 'Введіть новий нік!'; return; }
            if (newNick.length > 20) { errEl.textContent = 'Нік занадто довгий (макс. 20 символів)'; return; }
            errEl.textContent = '';
            const btn = document.getElementById('confirmEditNickBtn');
            btn.disabled = true;
            try {
                const acc = getAccount();
                if (acc && acc.playerId) {
                    // Зареєстрований гравець: змінюємо нік на сервері
                    const res = await authRequest('auth-change-nick', { playerId: acc.playerId, newNick });
                    if (res.success) {
                        setAccount({ playerId: acc.playerId, nick: newNick, login: acc.login, cups: (typeof acc.cups === 'number') ? acc.cups : 0, email: acc.email || '', sessionToken: acc.sessionToken });
                        updateProfileUI('✅ Нік змінено!');
                        document.getElementById('editNickModal').style.display = 'none';
                    } else {
                        errEl.textContent = res.error || 'Помилка зміни ніка';
                    }
                } else {
                    // Гість — нік зберігается локально (доки не скинуться дані браузера)
                    localStorage.setItem(GUEST_NICK_KEY, newNick);
                    updateProfileUI('✅ Нік змінено!');
                    document.getElementById('editNickModal').style.display = 'none';
                }
            } finally {
                btn.disabled = false;
            }
        }
;
document.getElementById('confirmEditNickBtn').addEventListener('click', doChangeNick);
;
document.getElementById('editNickInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') doChangeNick(); });
