// static/man.webp: one still of him, shown only where the browser can't draw him live. Run while the site is up.
import { chromium } from 'playwright-core';
import fs from 'fs';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage({ reducedMotion: 'reduce', deviceScaleFactor: 2, viewport: { width: 1440, height: 900 } });
await p.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, o) { return g.call(this, t, { ...o, preserveDrawingBuffer: true }); }; });
await p.goto('http://127.0.0.1:4322/'); await p.waitForSelector('body.lit');
const d = await p.evaluate(() => document.querySelector('.track canvas').toDataURL('image/webp', .9));
fs.writeFileSync(import.meta.dirname + '/../static/man.webp', Buffer.from(d.split(',')[1], 'base64')); await b.close();
