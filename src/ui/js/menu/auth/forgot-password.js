let fpEmail = '';
;
let fpLogin = '';
;
let fpResetToken = '';
;
let fpResendTimer = null;
;
function fpShowStep(stepId) {
            ['fpStepEmail', 'fpStepCode', 'fpStepNew', 'fpStepDone'].forEach(id => {
                document.getElementById(id).style.display = (id === stepId) ? 'block' : 'none';
            });
        }
;
function stopResendCooldown() {
            if (fpResendTimer) { clearInterval(fpResendTimer); fpResendTimer = null; }
        }
;
function maskEmail(v) {
            v = String(v || '');
            const at = v.indexOf('@');
            if (at <= 0) return v;
            return v[0] + '***' + v.slice(at);
        }
;
function startResendCooldown() {
            const btn = document.getElementById('fpResendCode');
            let left = 60;
            btn.disabled = true;
            stopResendCooldown();
            const tick = () => {
                document.getElementById('fpResendTimer').textContent = left;
                if (left <= 0) {
                    stopResendCooldown();
                    btn.disabled = false;
                    btn.innerHTML = 'Надіслати код ще раз';
                    return;
                }
                left--;
            };
            tick();
            fpResendTimer = setInterval(tick, 1000);
        }
;
document.getElementById('forgotPassLink').addEventListener('click', () => {
            audioManager.playClickSound();
            fpEmail = ''; fpLogin = ''; fpResetToken = '';
            document.getElementById('fpEmailInput').value = '';
            document.getElementById('fpEmailError').textContent = '';
            document.getElementById('loginModal').style.display = 'none';
            fpShowStep('fpStepEmail');
            document.getElementById('forgotPassModal').style.display = 'flex';
            setTimeout(() => document.getElementById('fpEmailInput').focus(), 50);
        });
;
document.getElementById('fpBackFromEmail').addEventListener('click', () => {
            audioManager.playClickSound();
            stopResendCooldown();
            document.getElementById('forgotPassModal').style.display = 'none';
            document.getElementById('loginModal').style.display = 'flex';
        });
;
async function fpRequestCode(emailRaw, errTarget) {
            errTarget.textContent = '';
            try {
                const res = await authRequest('auth-forgot-password', { email: emailRaw });
                if (!res.success) {
                    errTarget.textContent = res.error || 'Помилка надсилання';
                    return;
                }
                fpEmail = String(emailRaw || '').trim().toLowerCase();
                document.getElementById('fpMaskedEmail').textContent = maskEmail(fpEmail);
                document.getElementById('fpCodeInput').value = '';
                document.getElementById('fpCodeError').textContent = '';
                document.getElementById('fpDevHint').style.display = res.devMode ? 'block' : 'none';
                fpShowStep('fpStepCode');
                startResendCooldown();
                setTimeout(() => document.getElementById('fpCodeInput').focus(), 50);
            } catch (e) {
                errTarget.textContent = 'Помилка зʼєднання з сервером';
            }
        }
;
document.getElementById('fpSendCode').addEventListener('click', () => {
            const btn = document.getElementById('fpSendCode');
            btn.disabled = true;
            fpRequestCode(document.getElementById('fpEmailInput').value, document.getElementById('fpEmailError')).finally(() => { btn.disabled = false; });
        });
;
document.getElementById('fpEmailInput').addEventListener('keydown', (e) => {
            if (e.key === 'Enter') document.getElementById('fpSendCode').click();
        });
;
document.getElementById('fpResendCode').addEventListener('click', () => {
            if (document.getElementById('fpResendCode').disabled) return;
            audioManager.playClickSound();
            fpRequestCode(fpEmail, document.getElementById('fpCodeError'));
        });
;
document.getElementById('fpBackFromCode').addEventListener('click', () => {
            audioManager.playClickSound();
            stopResendCooldown();
            fpShowStep('fpStepEmail');
        });
;
async function fpConfirmCode() {
            const btn = document.getElementById('fpConfirmCode');
            const errEl = document.getElementById('fpCodeError');
            errEl.textContent = '';
            btn.disabled = true;
            try {
                const res = await authRequest('auth-verify-reset-code', { email: fpEmail, code: document.getElementById('fpCodeInput').value });
                if (!res.success) {
                    errEl.textContent = res.error || 'Неправильний код';
                    return;
                }
                fpResetToken = res.resetToken;
                fpLogin = res.login || '';
                document.getElementById('fpNewPassInput').value = '';
                document.getElementById('fpNewPass2Input').value = '';
                document.getElementById('fpNewPassError').textContent = '';
                stopResendCooldown();
                fpShowStep('fpStepNew');
                setTimeout(() => document.getElementById('fpNewPassInput').focus(), 50);
            } finally {
                btn.disabled = false;
            }
        }
;
document.getElementById('fpConfirmCode').addEventListener('click', fpConfirmCode);
;
document.getElementById('fpCodeInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') fpConfirmCode(); });
;
async function fpSetNewPassword() {
            const p1 = document.getElementById('fpNewPassInput').value;
            const p2 = document.getElementById('fpNewPass2Input').value;
            const errEl = document.getElementById('fpNewPassError');
            const btn = document.getElementById('fpConfirmNewPass');
            errEl.textContent = '';
            if (!p1 || p1.length < 4) { errEl.textContent = 'Пароль занадто короткий (мін. 4 символи)'; return; }
            if (p1 !== p2) { errEl.textContent = 'Паролі не збігаються'; return; }
            btn.disabled = true;
            try {
                const res = await authRequest('auth-reset-password-confirm', { resetToken: fpResetToken, newPassword: p1 });
                if (!res.success) {
                    errEl.textContent = res.error || 'Помилка зміни пароля';
                    return;
                }
                document.getElementById('fpLoginPrefill').textContent = fpLogin ? ('Логін: ' + fpLogin) : '';
                fpShowStep('fpStepDone');
            } finally {
                btn.disabled = false;
            }
        }
;
document.getElementById('fpConfirmNewPass').addEventListener('click', fpSetNewPassword);
;
document.getElementById('fpNewPass2Input').addEventListener('keydown', (e) => { if (e.key === 'Enter') fpSetNewPassword(); });
;
document.getElementById('fpGoLogin').addEventListener('click', () => {
            audioManager.playClickSound();
            document.getElementById('forgotPassModal').style.display = 'none';
            document.getElementById('loginError').textContent = '';
            if (fpLogin) document.getElementById('loginLoginInput').value = fpLogin;
            document.getElementById('loginPassInput').value = '';
            document.getElementById('loginModal').style.display = 'flex';
            setTimeout(() => document.getElementById('loginPassInput').focus(), 50);
        });
