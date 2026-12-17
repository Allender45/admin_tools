const SERVER = 'http://38.217.66.12:8080/event';
// Авторизация на приёмнике DC (тот же ключ, что у proc-upload.ps1)
const API_KEY = '74f54dacc63fcc19273f2b5878b854facf07f9a598a0d886';

function now() { return new Date().toISOString(); }

async function push(ev) {
  ev.t = now();
  const { buf = [] } = await chrome.storage.local.get('buf');
  buf.push(ev);
  await chrome.storage.local.set({ buf });
}

chrome.tabs.onCreated.addListener((tab) => {
  push({ type: 'tab-open', url: tab.url || tab.pendingUrl || '', title: tab.title || '' });
});

chrome.tabs.onUpdated.addListener((id, info, tab) => {
  if (info.url) {
    push({ type: 'nav', url: info.url, title: tab.title || '' });
  }
});

chrome.tabs.onRemoved.addListener((id) => {
  push({ type: 'tab-close', tabId: id });
});

async function flush() {
  const { buf = [] } = await chrome.storage.local.get('buf');
  if (!buf.length) return;
  try {
    const resp = await fetch(SERVER, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': API_KEY },
      body: JSON.stringify({ agent: 'browser', events: buf })
    });
    if (resp.ok) await chrome.storage.local.set({ buf: [] });
  } catch (e) { /* keep queue for next round */ }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create('flush', { periodInMinutes: 1 });
});
chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create('flush', { periodInMinutes: 1 });
});
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'flush') flush(); });
