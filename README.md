# ssl-proxy

HTTPS-проксі для локальних проєктів.

```bash
npm install
cp config.sample.js config.js
npm run cert
node index.js
```

Свої проєкти впишіть у `config.js`. Для `npm run cert` потрібен [mkcert](https://github.com/FiloSottile/mkcert).
Рядки для `/etc/hosts` і команди для сертифіката показує сторінка https://localhost.
