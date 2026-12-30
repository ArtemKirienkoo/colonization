const SIGN_TEXTURE = '../../assets/textures/menu/signs/sign-parchment.png';
;
(function applySignTexture() {
    const devSec = document.getElementById('devSignSection');
    if (devSec) {
        devSec.classList.add('textured');
        devSec.style.backgroundImage = "url('" + SIGN_TEXTURE + "')";
    }
})();
;
function applyDevDeckTexture() {
    const back = document.querySelector('.dev-deck-back');
    if (back && devCardTextures[0] && devCardTextures[0].complete && devCardTextures[0].naturalWidth > 0) {
        back.classList.add('textured');
        back.style.backgroundImage = "url('../../assets/textures/cards/dev-0.png')";
        back.style.backgroundSize = '100% 100%'; // повна текстура колоди, без обрізання
        back.style.backgroundPosition = 'center';
        back.style.backgroundRepeat = 'no-repeat';
        const icon = back.querySelector('.dev-deck-icon');
        if (icon) icon.style.display = 'none';
    }
}
;
const _devDeckInterval = setInterval(() => {
    if (devCardTextures[0] && devCardTextures[0].complete) { applyDevDeckTexture(); clearInterval(_devDeckInterval); }
}, 300);
