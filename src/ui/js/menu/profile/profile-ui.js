function updateProfileUI(statusText) {
            document.getElementById('profileBtnNick').textContent = getProfileNick();
            document.getElementById('profileModalNick').textContent = getProfileNick();
            const acc = getAccount();
            document.getElementById('profileModalLogin').textContent = acc ? ('Логін: ' + acc.login) : 'Гостьовий режим (акаунт не створено)';
            document.getElementById('profileModalId').textContent = 'ID: ' + getProfileId();
            document.getElementById('profileBtnCups').textContent = '🏆 ' + getProfileCups();
            document.getElementById('profileModalCups').textContent = '🏆 Кубки: ' + getProfileCups();
            // Email показуємо лише для акаунтів (потрібен для відновлення пароля)
            const emailEl = document.getElementById('profileModalEmail');
            if (emailEl) emailEl.textContent = (acc && acc.email) ? (acc.email) : '';
            const bindBtn = document.getElementById('bindEmailBtn');
            if (bindBtn) {
                bindBtn.style.display = (acc && acc.playerId) ? 'inline-block' : 'none';
                bindBtn.textContent = (acc && acc.email) ? '✉️ Змінити email' : '📧 Привʼязати email';
            }
            document.getElementById('logoutAccountBtn').style.display = (acc && acc.sessionToken) ? 'inline-block' : 'none';
            document.getElementById('profileStatus').textContent = statusText || (acc ? '✅ Акаунт активний' : '');
        }
