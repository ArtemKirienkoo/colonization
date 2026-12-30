const { registerEmailBindHandler } = require('./handlers/email-bind-handler');
const { registerFriendsListHandler } = require('./handlers/friends-list-handler');
const { registerFriendRequestsHandler } = require('./handlers/friend-requests-handler');
const { registerFriendsRemoveHandler } = require('./handlers/friends-remove-handler');
const { registerUserSearchHandler } = require('./handlers/user-search-handler');

function registerSocialHandlers(socket, dependencies) {
    registerEmailBindHandler(socket, dependencies);
    registerFriendsListHandler(socket, dependencies);
    registerFriendRequestsHandler(socket, dependencies);
    registerFriendsRemoveHandler(socket, dependencies);
    registerUserSearchHandler(socket, dependencies);
}

module.exports = { registerSocialHandlers };
