// Обробники гілок game-action (оригінальні тіла гілок verbatim).

function handleEndTurnAction(ctx) {
    const { emitActionError, room, socket } = ctx;

{
            emitActionError(socket, room, 'Використовуйте запит завершення ходу.');
        }
}

function handleBuildAction(ctx) {
    const { emitActionError, room, socket } = ctx;

{
            emitActionError(socket, room, 'Використовуйте перевірений запит будівництва.');
        }
}

module.exports = { handleEndTurnAction, handleBuildAction };
