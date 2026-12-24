// Copy this file to config.js, which git ignores, and put your projects there
const path = require('path');

// Made by `npm run cert`
const local_credentials = {
    cert    : path.join(__dirname, 'ssl', 'local.crt'),
    key     : path.join(__dirname, 'ssl', 'local.key')
};

module.exports = {
    base_port   : 443,
    base_url    : 'localhost',
    log_requests: true,

    // true opens the projects to other devices of the network, for example to a phone
    allow_network: false,

    // The page with the hosts lines and the certificate commands. localhost opens it before the hosts file is ready
    panel_domains: ['ssl-proxy.local', 'localhost'],

    local_credentials,

    // Put the paths of another certificate here to use it instead of the local one
    credentials : local_credentials,

    // Options for http-proxy library
    options: {
        ws: true
    },

    // Domains should be in your local hosts file
    hosts: [
        {
            name: 'project',
            domain: 'project.local',
            port_destination: 4000
        },
        {
            // The same domain on another port: https://project.local:8443
            name: 'project-api',
            domain: 'project.local',
            port_source: 8443,
            port_destination: 4001
        },
        {
            // A project on another machine
            name: 'remote',
            domain: 'remote.local',
            host_destination: '192.168.0.10',
            port_destination: 4002
        },
    ]
};
