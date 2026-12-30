document.getElementById('bindEmailBtn').addEventListener('click', () => {
            audioManager.playClickSound();
            const acc = getAccount();
            if (!acc || !acc.playerId) return;
            document.getElementById('bindEmailInput').value = acc.email || '';
            document.getElementById('bindEmailError').textContent = '';
            document.getElementById('bindEmailModal').style.display = 'flex';
            setTimeout(() => document.getElementById('bindEmailInput').focus(), 50);
        });
;
document.getElementById('backFromBindEmail').addEventListener('click', () => {
            audioManager.playClickSound();
            document.getElementById('bindEmailModal').style.display = 'none';
        });
;
async function doBindEmail() {
            const acc = getAccount();
            if (!acc || !acc.playerId) return;
            const btn = document.getElementById('confirmBindEmail');
            const errEl = document.getElementById('bindEmailError');
            errEl.textContent = '';
            btn.disabled = true;
            try {
                const res = await authRequest('account-bind-email', { playerId: acc.playerId, email: document.getElementById('bindEmailInput').value });
                if (res.success) {
                    setAccount(Object.assign({}, acc, { email: res.email }));
                    updateProfileUI('✅ Email привʼязано! Тепер ви зможете відновити пароль.');
                    document.getElementById('bindEmailModal').style.display = 'none';
                } else {
                    errEl.textContent = res.error || 'Помилка привʼязки email';
                }
            } finally {
                btn.disabled = false;
            }
        }
;
document.getElementById('confirmBindEmail').addEventListener('click', doBindEmail);
;
document.getElementById('bindEmailInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') doBindEmail(); });
