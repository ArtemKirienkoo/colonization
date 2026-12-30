let selectedPlayerIdForColor = null;
;
const colorOptions = document.querySelectorAll('.color-option');
;
const colorSelectionModal = document.getElementById('colorSelectionModal');
;
function updateColorSelectionModal(players, mySocketId) {
            const usedColors = new Set(players.map(p => p.color).filter(c => c));
            
            colorOptions.forEach(btn => {
                const color = btn.getAttribute('data-color');
                if (usedColors.has(color)) {
                    // Mark as occupied with white border and disable
                    btn.style.border = '4px solid #fff';
                    btn.style.cursor = 'not-allowed';
                    btn.style.opacity = '0.5';
                    btn.disabled = true;
                } else {
                    // Mark as available
                    btn.style.border = '3px solid #fff';
                    btn.style.cursor = 'pointer';
                    btn.style.opacity = '1';
                    btn.disabled = false;
                }
            });
        }
;
colorOptions.forEach(btn => {
            btn.addEventListener('click', () => {
                audioManager.playClickSound();
                if (!selectedPlayerIdForColor) return;
                
                // Don't allow clicking disabled (occupied) colors
                if (btn.disabled) return;
                
                const color = btn.getAttribute('data-color');
                // Send color change to server
                mpClient.changeColor(selectedPlayerIdForColor, color);
                
                // Do NOT save the color locally yet — wait for the server to confirm.
                // If the server rejects (color already taken), saving here would cause
                // two players to render with the same color in index.html.
                
                // Close modal; keep selectedPlayerIdForColor so we can retry on failure
                colorSelectionModal.style.display = 'none';
            });
        });
;
document.getElementById('cancelColorSelection').addEventListener('click', () => {
            audioManager.playClickSound();
            colorSelectionModal.style.display = 'none';
            selectedPlayerIdForColor = null;
        });
