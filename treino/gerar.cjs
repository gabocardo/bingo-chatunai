'use strict';
const fs = require('node:fs');
const path = require('node:path');

function read(file, encoding = 'utf8') {
  const folder = file.startsWith('vendor/') ? '../web' : '.';
  return fs.readFileSync(path.join(__dirname, folder, file), encoding);
}

const scripts = [];
const html = read('index.html')
  .replace(/<script[^>]*src="([^"]+)"[^>]*>\s*<\/script>/g, (_, file) => {
    scripts.push('<script>' + read(file).replace(/<\/script/gi, '<\\/script') + '</script>\n');
    return '';
  })
  .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, file) => {
    const css = read(file).replace(/url\(["']?(vendor\/[^"')]+\.woff2)["']?\)/g,
      (_, font) => 'url(data:font/woff2;base64,' + read(font, 'base64') + ')');
    return '<style>' + css + '</style>';
  })
  .replace('</body>', () => scripts.join('') + '</body>');

if (/supabase\.co|fetch\(/.test(html)) throw Error('Revise as conexões externas no simulador.');
fs.writeFileSync(path.join(__dirname, 'Bingo Chatunai - Testes.html'), html);
