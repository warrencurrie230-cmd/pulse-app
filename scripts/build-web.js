// Runs after `expo export --platform web` (see "build:web" in package.json).
// Turns the web build into an app you can add to your iPhone home screen, hosted on GitHub Pages.
const fs = require('fs');
const path = require('path');

const dist = path.join(__dirname, '..', 'dist');
const base = '/pulse-app'; // must match experiments.baseUrl in app.json

// 1. Home-screen settings for iPhone, plus the web app manifest.
const tags = `
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="Pulse">
<meta name="theme-color" content="#ffffff">
<link rel="apple-touch-icon" href="${base}/apple-touch-icon.png">
<link rel="manifest" href="${base}/manifest.webmanifest">`;
const indexFile = path.join(dist, 'index.html');
let html = fs.readFileSync(indexFile, 'utf8');
html = html.replace(/<title>.*?<\/title>/, '<title>Pulse</title>').replace('</head>', tags + '\n</head>');
fs.writeFileSync(indexFile, html);

fs.writeFileSync(path.join(dist, 'manifest.webmanifest'), JSON.stringify({
  name: 'Pulse', short_name: 'Pulse', start_url: base + '/', scope: base + '/', display: 'standalone',
  background_color: '#ffffff', theme_color: '#ffffff',
  icons: [{ src: base + '/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: base + '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
}, null, 2));

// 2. Icons.
for (const f of ['apple-touch-icon.png', 'icon-512.png']) fs.copyFileSync(path.join(__dirname, '..', 'assets', 'web', f), path.join(dist, f));

// 3. GitHub Pages: serve the app for any address (e.g. /pulse-app/health), and don't hide the _expo folder.
fs.copyFileSync(indexFile, path.join(dist, '404.html'));
fs.writeFileSync(path.join(dist, '.nojekyll'), '');

console.log('Web app ready in dist/');
