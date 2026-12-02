// Balon Kimde? - TikTok köprüsü
// Kullanım:  node balon.mjs kullaniciadin
// Bulutta: TIKTOK_USER ortam değişkenine kullanıcı adını yaz, başlatma komutu: npm start
import http from 'node:http';
import fs from 'node:fs';
import { TikTokLiveConnection, WebcastEvent } from 'tiktok-live-connector';

const user = (process.argv[2] || process.env.TIKTOK_USER || '').replace('@', '').trim();
const PORT = Number(process.env.PORT) || 3000;
if (!user) {
  console.log('Kullanım: node balon.mjs kullaniciadin');
  process.exit(1);
}

// Oyuna olay gönderen kanal (Server-Sent Events, ek paket gerekmez)
const clients = new Set();
function push(obj) {
  const data = `data: ${JSON.stringify(obj)}\n\n`;
  for (const res of clients) res.write(data);
}

http.createServer((req, res) => {
  if (req.url === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write('retry: 2000\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }
  if (req.url === '/' || req.url.startsWith('/?')) {
    fs.readFile(new URL('./index.html', import.meta.url), (err, buf) => {
      if (err) { res.writeHead(500); res.end('index.html bulunamadı (balon.mjs ile aynı klasörde olmalı)'); return; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(buf.toString('utf8').replace('false/*BRIDGE*/', 'true'));
    });
    return;
  }
  res.writeHead(404); res.end();
}).listen(PORT, '0.0.0.0', () => console.log(`Oyun hazır, port ${PORT}. Adres sonuna ?pad=0 ekle`));

// Bulut hizmetleri boştaki bağlantıyı keser; 20 sn'de bir nabız gönder
setInterval(() => { for (const res of clients) res.write(': ping\n\n'); }, 20000);

// TikTok bağlantısı (yayın kapalıysa ya da bağlantı koparsa kendini yeniler)
let retryTimer = null;
function retry(sec) {
  if (retryTimer) return;
  retryTimer = setTimeout(() => { retryTimer = null; start(); }, sec * 1000);
}
function start() {
  const conn = new TikTokLiveConnection(user);
  const who = d => d.user?.uniqueId || d.user?.nickname || 'izleyici';

  conn.on(WebcastEvent.CHAT, d => push({ t: 'chat', u: who(d), c: d.comment || '' }));
  conn.on(WebcastEvent.LIKE, d => push({ t: 'like', u: who(d), n: d.likeCount || 1 }));
  conn.on(WebcastEvent.GIFT, d => {
    const g = d.giftDetails || {};
    if (g.giftType === 1 && !d.repeatEnd) return; // seri hediyede yalnızca sonuncuyu say
    push({ t: 'gift', u: who(d), name: g.giftName || 'hediye', d: g.diamondCount || d.diamondCount || 1 });
    console.log(`Hediye: ${who(d)} -> ${g.giftName}`);
  });
  conn.on('disconnected', () => { console.log('Bağlantı koptu, 10 sn sonra yeniden denenecek'); retry(10); });
  conn.on('error', e => console.log('Hata:', e?.message || e));

  conn.connect()
    .then(s => console.log(`TikTok'a bağlandı (oda ${s.roomId})`))
    .catch(e => { console.log(`Bağlanamadı (${e?.message || e}). Yayın açık mı? 15 sn sonra tekrar denenecek`); retry(15); });
}
start();
      
