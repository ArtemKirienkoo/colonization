let loadingInterval = null;
;
function startLoadingAnimation() {
            const dotsElement = document.getElementById('loadingDots');
            if (!dotsElement) return;
            
            let dotCount = 0;
            loadingInterval = setInterval(() => {
                dotCount = (dotCount % 3) + 1;
                dotsElement.textContent = '.'.repeat(dotCount);
            }, 500);
        }
;
function stopLoadingAnimation() {
            if (loadingInterval) {
                clearInterval(loadingInterval);
                loadingInterval = null;
            }
        }
;
const observer = new MutationObserver(() => {
            addHoverSounds();
        });
;
observer.observe(document.body, { childList: true, subtree: true });
