// Фасад генерації серверної карти та топології.
const { createServerTopology } = require('./map/topology');
const { generateServerMap } = require('./map/map-generator');

module.exports = { createServerTopology, generateServerMap };
