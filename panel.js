// The page with what to put into the hosts file and how to make the certificate
const { getDomains } = require('./domains');

function escapeHtml(text) {
    return text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);
}

function getHostsLines() {
    const lines = getDomains()
        .filter((domain) => domain !== 'localhost')
        .flatMap((domain) => {
            const line = `127.0.0.1\t${domain}`;
            // Without an IPv6 line macOS looks for .local names in the network and each request waits for seconds
            return domain.endsWith('.local') ? [line, `::1\t\t${domain}`] : [line];
        });

    return ['# ssl-proxy', ...lines, '# end of ssl-proxy'].join('\n');
}

function getSnippet(text) {
    return `<div class="snippet"><pre>${escapeHtml(text)}</pre><button type="button">Копіювати</button></div>`;
}

function renderPanel() {
    return `<!DOCTYPE html>
<html lang="uk">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>SSL proxy</title>
<style>
    :root { color-scheme: light dark; --line: light-dark(#d8dce2, #3a3f47); --code: light-dark(#f4f5f7, #1d2025); }
    body { max-width: 760px; margin: 40px auto; padding: 0 20px; font: 16px/1.5 system-ui, sans-serif; background: light-dark(#fff, #15171a); color: light-dark(#1c1f24, #e4e6ea); }
    h1 { font-size: 26px; }
    h2 { margin-top: 40px; font-size: 20px; }
    code, pre { font: 14px/1.6 ui-monospace, Menlo, monospace; }
    .snippet { display: flex; align-items: flex-start; margin: 8px 0 20px; background: var(--code); border: 1px solid var(--line); border-radius: 8px; }
    pre { flex: 1; min-width: 0; margin: 0; padding: 14px 16px; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 8; }
    button { flex: none; margin: 9px; padding: 5px 12px; font: inherit; font-size: 13px; color: inherit; background: light-dark(#fff, #2a2e35); border: 1px solid var(--line); border-radius: 6px; cursor: pointer; }
    button:hover { border-color: currentColor; }
</style>
</head>
<body>
<h1>SSL proxy</h1>
<p>Домени тут беруться з <code>config.js</code>. Після зміни конфігу перезапустіть проксі й повторіть кроки 1 і 2.</p>

<h2>1. Файл hosts</h2>
<p>Відкрийте файл:</p>
${getSnippet('sudo nano /etc/hosts')}
<p>Вставте в кінець. Якщо блок <code># ssl-proxy</code> там уже є, замініть його цілком:</p>
${getSnippet(getHostsLines())}

<h2>2. Сертифікат</h2>
<p>Один раз поставте mkcert:</p>
${getSnippet('brew install mkcert')}
<p>Згенеруйте сертифікат на всі домени. Перший запуск попросить пароль, щоб додати локальний CA в довірені:</p>
${getSnippet(`cd "${__dirname}" && npm run cert`)}
<p>Перезапустіть проксі, він підхопить новий сертифікат сам. Діє сертифікат близько 2 років і 3 місяців, раніше його треба оновити лише після додавання домену.</p>

<h2>3. Node-сервіси, один раз на весь Mac</h2>
<p>Node не бере сертифікати із системи. Ця команда додає локальний CA в <code>~/.zprofile</code> одразу для всіх Node-сервісів, окремо в кожному нічого прописувати не треба. Запускати її повторно безпечно:</p>
${getSnippet(`grep -qs NODE_EXTRA_CA_CERTS ~/.zprofile || echo "export NODE_EXTRA_CA_CERTS=\\"$(mkcert -CAROOT)/rootCA.pem\\"" >> ~/.zprofile; source ~/.zprofile`)}
<p>Уже запущені сервіси цього не побачать, їх треба перезапустити: з цієї ж або нової вкладки термінала. Якщо запускаєте з IDE, спершу закрийте її повністю через <code>⌘Q</code>.</p>
<p>Помилка <code>UNABLE_TO_VERIFY_LEAF_SIGNATURE</code> означає, що сервіс запущено без цієї змінної. Перевірте її там, звідки він запускається, має бути шлях до <code>rootCA.pem</code>:</p>
${getSnippet('echo $NODE_EXTRA_CA_CERTS')}

<script>
    document.querySelectorAll('.snippet').forEach((snippet) => {
        const button = snippet.querySelector('button');
        const pre = snippet.querySelector('pre');

        button.addEventListener('click', async () => {
            try {
                await navigator.clipboard.writeText(pre.textContent);
                button.textContent = 'Скопійовано';
            }
            catch (error) {
                // The browser did not let us copy, so leave the text selected for Cmd+C
                getSelection().selectAllChildren(pre);
                button.textContent = 'Натисніть ⌘C';
            }

            setTimeout(() => { button.textContent = 'Копіювати'; }, 2000);
        });
    });
</script>
</body>
</html>`;
}

module.exports = { renderPanel };
