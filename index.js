const fs = require('fs');
const https = require('https');
const net = require('net');
const express = require('express');
const http_proxy = require('http-proxy')

const config = require('./config');
const { renderPanel } = require('./panel');

function getTimeFormatted(start_time) {
    if (!start_time) return '';
    let execution_time = Date.now() - start_time;
    let bg_color = '\x1b[44m';
    if (execution_time > 500) {
        bg_color = '\x1b[41m';
    }
    else if (execution_time > 100) {
        bg_color = '\x1b[48;5;208m';
    }

    let timeValue = execution_time >= 1000 ? Math.round(execution_time / 1000) : execution_time;
    let unit = execution_time >= 1000 ? 'sec' : 'ms';
    let timeString = `${String(timeValue).padStart(3, ' ')} ${unit.padEnd(3, ' ')}`;

    return `\x1b[37m${bg_color} ${timeString} \x1b[0m`;
}

function getStatusFormatted(statusCode) {
    if (!statusCode) return ' --- ';
    let color = '\x1b[37m';
    if (statusCode >= 500) color = '\x1b[31m';
    else if (statusCode >= 400) color = '\x1b[33m';
    else if (statusCode >= 300) color = '\x1b[36m';
    else if (statusCode >= 200) color = '\x1b[32m';
    return ` ${color}${statusCode}\x1b[0m `;
}

let servers = [];

// Initialize proxy
const domains = {};
config.hosts.forEach((item) => {
    domains[`${item.domain}:${item.port_source || config.base_port}`] = item;
});

function getTarget(protocol, info) {
    return `${protocol}://${info.host_destination || config.base_url}:${info.port_destination}`;
}

function isLocalAddress(address) {
    return address === '::1' || /^(::ffff:)?127\./.test(address);
}

function refuseUpgrade(socket, status) {
    socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`, () => socket.destroy());
}

// For a WebSocket http-proxy gives the client socket instead of res
function failRequest(error, req, res) {
    if (req.is_failed) return;
    req.is_failed = true;

    let info = req.proxy_info;
    let is_socket = res instanceof net.Socket;
    let is_started = is_socket ? req.is_upgraded : res.headersSent;
    // When localhost refuses both IPv4 and IPv6, the error has a code but no message
    let reason = error.message || error.code;
    let status_formatted = getStatusFormatted(is_started ? res.statusCode : 502);

    console.log(getTimeFormatted(req.start_time), status_formatted, `[${info.name || info.domain}]:`, req.method, req.originalUrl || req.url, req.proxy_target, `Main proxy error:`, reason);

    if (is_started) {
        // Too late for a status, so the client has to see a broken connection
        res.destroy();
    }
    else if (is_socket) {
        refuseUpgrade(res, '502 Bad Gateway');
    }
    else {
        // The rest of the request body has nowhere to go
        req.resume();
        res.status(502).type('text').send(`${info.name || info.domain} does not answer on ${req.proxy_target}: ${reason}`);
    }
}

let main_proxy = http_proxy.createProxyServer(config.options);
main_proxy.on('error', failRequest);

main_proxy.on('proxyReq', function (proxy_req, req, res) {
    // http-proxy keeps the backend connection when the client leaves before the end of the answer
    res.on('close', () => proxy_req.destroy());
});

main_proxy.on('proxyRes', function (proxy_res, req, res) {
    proxy_res.on('close', () => {
        if (!proxy_res.complete && !res.destroyed) {
            failRequest(new Error('backend closed the connection in the middle of the answer'), req, res);
        }
    });
});

main_proxy.on('proxyReqWs', function (proxy_req, req) {
    proxy_req.on('upgrade', () => {
        req.is_upgraded = true;
    });
});

let app = express();
app.use(function (req, res, next) {
    if (!config.panel_domains.includes(req.hostname)) {
        return next();
    }

    res.send(renderPanel());
});
app.use(function (req, res) {
    req.start_time = Date.now();
    let start_time = req.start_time;
    let server = servers.find((item) => item.server === req.socket.server);
    let info = server ? domains[`${req.hostname}:${server.port}`] : null;

    if (info) {
        try {
            let target = getTarget('http', info);

            if (config.log_requests) {
                res.on('finish', () => {
                    // failRequest has already logged it
                    if (req.is_failed) return;

                    let time_formatted = getTimeFormatted(req.start_time);
                    let status_formatted = getStatusFormatted(res.statusCode);
                    console.log(time_formatted, status_formatted, `[${info.name || info.domain}]:`, req.method, req.originalUrl, target);
                });
            }

            req.proxy_info = info;
            req.proxy_target = target;

            main_proxy.web(req, res, { target });
        }
        catch (e) {
            failRequest(e, req, res);
        }

    }
    else {
        res.sendStatus(404);
    }
});
// ---

// Initialize servers
let credentials = {};
if (config.credentials) {
    [
        'cert',
        'key',
        'ca'
    ].forEach((key) => {
        if (!config.credentials[key]) {
            return;
        }

        credentials[key] = fs.readFileSync(config.credentials[key]);
    });
}

// Several domains may share a port
const ports = new Set([config.base_port, ...config.hosts.map((item) => item.port_source || config.base_port)]);

ports.forEach((port) => {
    let server = https.createServer(credentials, app)
        .listen(port)
        .on('listening', () => {
            console.log(`SSL proxy started on port ${port}`)
            if (port === config.base_port) {
                console.log(`Hosts file and certificate: https://${config.panel_domains[0]}`);
            }
        })
        .on('error', function (error) {
            console.error(`SSL proxy error`, error);
            process.exit(1);
        });

    // An ordinary user can open port 443 only on all the interfaces of macOS, so the network is refused here
    server.on('connection', (socket) => {
        if (config.allow_network || isLocalAddress(socket.remoteAddress)) return;

        console.log(`Refused a connection from ${socket.remoteAddress}, allow_network in config.js is off`);
        socket.destroy();
    });

    server.on('upgrade', function (req, socket, head) {
        req.start_time = Date.now();
        let info = domains[`${req.socket.servername}:${port}`];

        socket.on('error', (error) => {
            let time_formatted = getTimeFormatted(req.start_time);
            let status_formatted = getStatusFormatted(null);
            console.log(time_formatted, status_formatted, `Socket error ${req.proxy_target || req.socket.servername}${req.url}:`, error);//remove!
        });

        if (!info) {
            return refuseUpgrade(socket, '404 Not Found');
        }

        // http-proxy adds the path of the request itself
        let target = getTarget('ws', info);
        if (config.log_requests) {
            console.log(`[${info.name || info.domain}]:`, 'WSS', `${target}${req.url}`);
        }

        req.proxy_info = info;
        req.proxy_target = target;

        try {
            main_proxy.ws(req, socket, head, { target });
        }
        catch (e) {
            failRequest(e, req, socket);
        }
    });

    servers.push({
        port,
        server: server
    });
});
// ---



