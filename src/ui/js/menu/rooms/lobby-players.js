function updatePlayersList(players, mySocketId) {
            const playersList = document.getElementById('playersList');
            const colorMap = {
                'red': '#e74c3c',
                'blue': '#3498db',
                'yellow': '#f1c40f',
                'green': '#27ae60'
            };
            const defaultColors = ['red', 'blue', 'yellow', 'green'];
            
            // Ensure all players have colors
            players.forEach((p, index) => {
                if (!p.color) {
                    p.color = defaultColors[index] || 'red';
                }
            });
            
            playersList.innerHTML = players.map((p, index) => {
                const color = colorMap[p.color] || '#f39c12';
                const isCurrentUser = p.id === mySocketId;
                const isHostPlayer = p.isHost;
                
                // Determine player label (use the player's nickname instead of generic "Гравець"/"Хозяїн")
                const productName = p.name || 'Гравець';
                let playerLabel;
                if (isHostPlayer && isCurrentUser) {
                    playerLabel = productName + ' (ви)';
                } else if (isHostPlayer && !isCurrentUser) {
                    playerLabel = productName + ' (хозяїн)';
                } else if (!isHostPlayer && isCurrentUser) {
                    playerLabel = productName + ' (ви)';
                } else {
                    playerLabel = productName;
                }
                
                // Determine if color button should be enabled
                const canChangeColor = isCurrentUser;
                const buttonDisabled = canChangeColor ? '' : 'disabled';
                const buttonCursor = canChangeColor ? 'pointer' : 'not-allowed';
                const buttonOpacity = canChangeColor ? '1' : '0.6';
                
                // For non-current-user players, use simpler layout
                if (!isCurrentUser && !isHostPlayer) {
                    return `<div style="padding: 8px; background: ${color}22; border-radius: 5px; color: ${color}; border-left: 4px solid ${color}; display: flex; align-items: center; justify-content: space-between;">
                        <span style="display: flex; align-items: center; gap: 8px;"><span class="room-player-avatar" style="${avatarBgStyle(p.avatar)}"></span>${playerLabel}</span>
                        <button disabled class="color-swatch-static" style="width: 32px; height: 32px; border-radius: 50%; --swatch: ${color}; border: 3px solid #fff; box-shadow: 0 0 0 2px #fff; cursor: not-allowed; transition: all 0.2s; padding: 0; opacity: 0.6;" title="Колір іншого гравця"></button>
                    </div>`;
                }
                
                // For current user and host, show full layout with color button
                return `<div style="padding: 8px; background: ${color}22; border-radius: 5px; color: ${color}; border-left: 4px solid ${color}; display: flex; align-items: center; justify-content: space-between;">
                    <span style="display: flex; align-items: center; gap: 8px;"><span class="room-player-avatar" style="${avatarBgStyle(p.avatar)}"></span>${playerLabel}</span>
                    <button class="change-color-btn" data-player-id="${p.id}" ${buttonDisabled} style="width: 32px; height: 32px; border-radius: 50%; --swatch: ${color}; border: 4px solid #fff; cursor: ${buttonCursor}; transition: all 0.2s; padding: 0; opacity: ${buttonOpacity};" title="${canChangeColor ? 'Змінити колір' : 'Можна змінити тільки свій колір'}"></button>
                </div>`;
            }).join('');
            
            // Add click handlers to color change buttons (only for current user)
            document.querySelectorAll('.change-color-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    audioManager.playClickSound();
                    const playerId = btn.getAttribute('data-player-id');
                    // Only allow changing own color
                    if (playerId === mySocketId) {
                        selectedPlayerIdForColor = playerId;
                        colorSelectionModal.style.display = 'flex';
                    }
                });
            });
        }
