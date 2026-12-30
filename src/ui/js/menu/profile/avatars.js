const AVATAR_KEY = 'avatarIcon';
;
const AVATAR_ICONS = Array.from({ length: 20 }, (_, i) => `../../assets/textures/player-icons/icon-${i}.png`);
;
function normalizeAvatarIndex(v) {
            const n = parseInt(v, 10);
            return (Number.isInteger(n) && n >= 0 && n < AVATAR_ICONS.length) ? n : 0;
        }
;
function getAvatarIndex() {
            return normalizeAvatarIndex(localStorage.getItem(AVATAR_KEY));
        }
;
function setAvatarIndex(i) {
            localStorage.setItem(AVATAR_KEY, String(normalizeAvatarIndex(i)));
        }
;
function avatarBgStyle(i) {
            const idx = normalizeAvatarIndex(i);
            return `background-image: url('${AVATAR_ICONS[idx]}'); background-size: contain; background-position: center;`;
        }
;
function applyAvatarToEl(el) {
            if (!el) return;
            const idx = getAvatarIndex();
            el.style.backgroundImage = `url("${AVATAR_ICONS[idx]}")`;
            el.style.backgroundSize = 'contain';
            el.style.backgroundPosition = 'center';
            // svg-заглушка (силует людини) більше не потрібна — малюється іконка
            const svg = el.querySelector('svg');
            if (svg) svg.style.display = 'none';
        }
;
function applyAvatarEverywhere() {
            applyAvatarToEl(document.querySelector('#profileBtn .profile-avatar'));
            applyAvatarToEl(document.querySelector('#profileModal .profile-avatar'));
        }
;
const AVATAR_COLS = 5;
;
const AVATAR_ROWS = 4;
;
function layoutAvatarGrid() {
            const grid = document.getElementById('avatarGrid');
            const modal = document.getElementById('avatarModal');
            if (!grid || !modal || modal.style.display === 'none') return;
            const cs = getComputedStyle(grid);
            const gapX = parseFloat(cs.columnGap) || 12;
            const gapY = parseFloat(cs.rowGap) || 14;
            const w = grid.clientWidth, h = grid.clientHeight;
            if (!w || !h) return;
            const d = Math.floor(Math.min((w - (AVATAR_COLS - 1) * gapX) / AVATAR_COLS,
                                         (h - (AVATAR_ROWS - 1) * gapY) / AVATAR_ROWS) * 0.9);
            grid.style.setProperty('--avatar-d', Math.max(32, d) + 'px');
        }
;
function openAvatarPicker() {
            const grid = document.getElementById('avatarGrid');
            if (!grid) return;
            grid.innerHTML = '';
            const cur = getAvatarIndex();
            for (let i = 0; i < AVATAR_ICONS.length; i++) {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'avatar-option' + (i === cur ? ' selected' : '');
                // Пункт 1: через змінну --avatar-img (CSS підхоплює з !important і перебиває
                // загальний стиль кнопок .settings-box button, що раніше затирав фон)
                b.style.setProperty('--avatar-img', `url("${AVATAR_ICONS[i]}")`);
                b.style.backgroundImage = `url("${AVATAR_ICONS[i]}")`;
                b.title = 'Іконка ' + (i + 1);
                b.addEventListener('click', () => {
                    audioManager.playClickSound();
                    setAvatarIndex(i);
                    applyAvatarEverywhere();
                    grid.querySelectorAll('.avatar-option').forEach((el, k) => el.classList.toggle('selected', k === i));
                    // коротка пауза, щоб побачити підсвітку вибору, і назад у профіль
                    setTimeout(() => {
                        document.getElementById('avatarModal').style.display = 'none';
                        document.getElementById('profileModal').style.display = 'flex';
                    }, 350);
                });
                grid.appendChild(b);
            }
            document.getElementById('profileModal').style.display = 'none';
            document.getElementById('avatarModal').style.display = 'flex';
            requestAnimationFrame(layoutAvatarGrid);
        }
