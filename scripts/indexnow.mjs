#!/usr/bin/env node
// Ping IndexNow (Bing, Yandex, Seznam, Naver…) with every URL in the live sitemap.
// Usage: node scripts/indexnow.mjs [extra-url ...]
// The key file lives at public/<key>.txt and must be deployed first.
const HOST = "milypay.xyz";
const KEY = "264317ef886142d19a8a128419da7670";
const sitemap = await (await fetch("https://" + HOST + "/sitemap.xml")).text();
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).concat(process.argv.slice(2));
const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: "https://" + HOST + "/" + KEY + ".txt", urlList: urls }),
});
console.log("IndexNow", res.status, res.statusText, "-", urls.length, "URLs");
