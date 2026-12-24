// Makes one locally trusted certificate for all the domains of config.js. Run it again after adding a domain
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const config = require('./config');
const { getDomains } = require('./domains');

const { cert, key } = config.local_credentials;
const domains = getDomains();

function runMkcert(args) {
    execFileSync('mkcert', args, { stdio: 'inherit' });
}

// The folder is not in git
fs.mkdirSync(path.dirname(cert), { recursive: true });

try {
    // Adds the local CA to the system trust store, does nothing when it is already there
    runMkcert(['-install']);
    runMkcert(['-cert-file', cert, '-key-file', key, ...domains]);
}
catch (error) {
    console.error(error.code === 'ENOENT' ? 'mkcert is not installed: brew install mkcert' : error.message);
    process.exit(1);
}

console.log(`Restart the proxy to use the certificate (${domains.length} domains)`);
