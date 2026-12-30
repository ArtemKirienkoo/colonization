document.getElementById('openRegisterBtn').addEventListener('click', () => {
            audioManager.playClickSound();
            document.getElementById('regError').textContent = '';
            document.getElementById('regLoginInput').value = '';
            document.getElementById('regPassInput').value = '';
            const _re = document.getElementById('regEmailInput');
            if (_re) _re.value = '';
            document.getElementById('profileModal').style.display = 'none';
            document.getElementById('registerModal').style.display = 'flex';
            document.getElementById('regLoginInput').focus();
        });
;
document.getElementById('backFromRegister').addEventListener('click', () => {
            audioManager.playClickSound();
            document.getElementById('registerModal').style.display = 'none';
            updateProfileUI();
            document.getElementById('profileModal').style.display = 'flex';
        });
;
async function doRegister() {
            audioManager.playClickSound();
            const login = document.getElementById('regLoginInput').value.trim();
            const password = document.getElementById('regPassInput').value;
            const emailRaw = (document.getElementById('regEmailInput')?.value || '').trim();
            const errEl = document.getElementById('regError');
            if (!login || !password) {
                errEl.textContent = 'Введіть логін і пароль!';
                return;
            }
            // Email необов'язковий (п.4): якщо введено — мінімальна перевірка формату
            if (emailRaw && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) {
                errEl.textContent = 'Введіть коректний email або лишіть поле порожнім';
                return;
            }
            errEl.textContent = '';
            const btn = document.getElementById('confirmRegisterBtn');
            btn.disabled = true;
            try {
                const res = await authRequest('auth-register', { login, password, nick: login, email: emailRaw || undefined });
                if (res.success) {
                    setAccount({ playerId: res.playerId, nick: res.nick, login: res.login || res.nick, cups: (typeof res.cups === 'number') ? res.cups : 0, email: res.email || '', sessionToken: res.sessionToken });
                    document.getElementById('registerModal').style.display = 'none';
                    updateProfileUI('✅ Акаунт створено! Нік можно змінити.');
                    document.getElementById('profileModal').style.display = 'flex';
                } else {
                    errEl.textContent = res.error || 'Помилка реєстрації';
                }
            } finally {
                btn.disabled = false;
            }
        }
;
document.getElementById('confirmRegisterBtn').addEventListener('click', doRegister);
;
document.getElementById('openLoginBtn').addEventListener('click', () => {
            audioManager.playClickSound();
            document.getElementById('loginError').textContent = '';
            document.getElementById('loginLoginInput').value = '';
            document.getElementById('loginPassInput').value = '';
            document.getElementById('profileModal').style.display = 'none';
            document.getElementById('loginModal').style.display = 'flex';
            document.getElementById('loginLoginInput').focus();
        });
;
document.getElementById('backFromLogin').addEventListener('click', () => {
            audioManager.playClickSound();
            document.getElementById('loginModal').style.display = 'none';
            updateProfileUI();
            document.getElementById('profileModal').style.display = 'flex';
        });
;
async function doLogin() {
            audioManager.playClickSound();
            const login = document.getElementById('loginLoginInput').value.trim();
            const password = document.getElementById('loginPassInput').value;
            const errEl = document.getElementById('loginError');
            if (!login || !password) {
                errEl.textContent = 'Введіть логін і пароль!';
                return;
            }
            errEl.textContent = '';
            const btn = document.getElementById('confirmLoginBtn');
            btn.disabled = true;
            try {
                const res = await authRequest('auth-login', { login, password, nick: login });
                if (res.success) {
                    setAccount({ playerId: res.playerId, nick: res.nick, login: res.login || res.nick, cups: (typeof res.cups === 'number') ? res.cups : 0, email: res.email || '', sessionToken: res.sessionToken });
                    document.getElementById('loginModal').style.display = 'none';
                    updateProfileUI('✅ Ви увійшли в акаунт');
                    document.getElementById('profileModal').style.display = 'flex';
                } else {
                    errEl.textContent = res.error || 'Помилка входу';
                }
            } finally {
                btn.disabled = false;
            }
        }
;
document.getElementById('confirmLoginBtn').addEventListener('click', doLogin);
;
document.getElementById('regLoginInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') doRegister(); });
;
document.getElementById('regPassInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') doRegister(); });
;
document.getElementById('regEmailInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') doRegister(); });
;
document.getElementById('loginLoginInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin(); });
;
document.getElementById('loginPassInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin(); });
