const GUEST_NICK_KEY = 'profileNick';
;
const GUEST_ID_KEY = 'guestId';
;
const GUEST_CUPS_KEY = 'guestCups';
;
const ACCOUNT_KEY = 'playerAccount';
;
function randomGuestNick() {
            return 'Гравець' + Math.floor(1000 + Math.random() * 9000);
        }
;
function randomGuestId() {
            const bytes = new Uint8Array(16);
            window.crypto.getRandomValues(bytes);
            return 'guest-' + Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
        }
;
function getGuestNick() {
            let n = localStorage.getItem(GUEST_NICK_KEY);
            if (!n) { n = randomGuestNick(); localStorage.setItem(GUEST_NICK_KEY, n); }
            return n;
        }
;
function getGuestId() {
            let id = localStorage.getItem(GUEST_ID_KEY);
            if (!id) { id = randomGuestId(); localStorage.setItem(GUEST_ID_KEY, id); }
            return id;
        }
;
function getGuestCups() {
            const v = parseInt(localStorage.getItem(GUEST_CUPS_KEY), 10);
            return isNaN(v) ? 0 : v;
        }
;
function getAccount() {
            try { return JSON.parse(localStorage.getItem(ACCOUNT_KEY)); } catch (e) { return null; }
        }
;
function setAccount(acc) {
            if (acc) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(acc));
            else localStorage.removeItem(ACCOUNT_KEY);
        }
;
function getProfileNick() {
            const acc = getAccount();
            return (acc && acc.nick) ? acc.nick : getGuestNick();
        }
;
function getProfileId() {
            const acc = getAccount();
            return (acc && acc.playerId) ? acc.playerId : getGuestId();
        }
;
function getProfileCups() {
            const acc = getAccount();
            if (acc && typeof acc.cups === 'number') return acc.cups;
            return getGuestCups();
        }
