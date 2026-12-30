const originalUpdatePlayersList = updatePlayersList;
;
updatePlayersList = function(players, mySocketId) {
            originalUpdatePlayersList(players, mySocketId);
            // Update color selection modal if it's visible
            if (colorSelectionModal.style.display === 'flex') {
                updateColorSelectionModal(players, mySocketId);
            }
        };
