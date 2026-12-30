(function initProfileSign() {
            const btn = document.getElementById('profileBtn');
            if (!btn) return;
            const w = 280;                            // ширина бейджа у CSS
            const h = Math.round(w * 791 / 1255);     // ~177px — пропорція sign-parchment.png
            btn.style.height = h + 'px';
            btn.style.paddingTop = Math.round(h * 0.319) + 'px';
            btn.style.paddingBottom = Math.round(h * 0.094) + 'px';
        })();
