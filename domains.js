const config = require('./config');

// Every domain that the proxy answers on, without repeats
function getDomains() {
    return [...new Set([...config.panel_domains, ...config.hosts.map((item) => item.domain)])];
}

module.exports = { getDomains };
