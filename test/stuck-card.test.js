import test from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULTS } from '../src/config.js';
import { YanPresence } from '../src/index.js';

// A paused song once stayed on the card, its bar run out to the end, because a
// SET_ACTIVITY that timed out (but that Discord had applied) was taken to mean
// "nothing on screen", so the pause had nothing to take down.

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function makeApp({ failFirst }) {
  const app = new YanPresence({
    ...DEFAULTS,
    clientId: '1533115403742740532',
    placeholderImageKey: 'blank',
    clearDelayMs: 40,
    minUpdateIntervalMs: 0,
    tv: { ...DEFAULTS.tv, enabled: false },
  });
  const sent = [];
  let calls = 0;
  app.rpc = {
    ready: true,
    on() {},
    async setActivity(activity) {
      calls++;
      sent.push(activity === null ? 'clear' : activity.timestamps ? 'playing' : 'paused');
      if (failFirst && calls === 1) throw new Error('SET_ACTIVITY timed out');
    },
    async clearActivity() {
      sent.push('clear');
    },
  };
  app.enrich = async () => {};
  app.retryDelayMs = 30;
  return { app, sent };
}

const snapshot = (state, position) => ({
  state,
  active: true,
  receivedAt: Date.now(),
  track: {
    name: 'In the End', artist: 'LINKIN PARK', album: 'Hybrid Theory', albumArtist: '',
    duration: 216.3, position, key: 'pid:X', albumKey: 'x',
  },
});

test('a pause after a timed-out update still clears the card', async () => {
  const { app, sent } = makeApp({ failFirst: true });
  app.onSnapshot(snapshot('playing', 60));
  await sleep(10);
  app.onSnapshot(snapshot('paused', 61));
  await sleep(200);
  app.stop();
  assert.equal(sent.at(-1), 'clear');
  assert.equal(app.lastSentJson, 'null');
});

test('a failed update is sent again while still playing', async () => {
  const { app, sent } = makeApp({ failFirst: true });
  app.onSnapshot(snapshot('playing', 60));
  await sleep(150);
  app.stop();
  assert.deepEqual(sent, ['playing', 'playing']);
  assert.notEqual(app.lastSentJson, null);
});

test('a pause right after a Discord reconnect clears the card', async () => {
  const { app, sent } = makeApp({ failFirst: false });
  app.onSnapshot(snapshot('playing', 60));
  await sleep(10);
  app.onSnapshot(snapshot('paused', 61));
  app.lastSentJson = null; // what the `ready` handler does on a reconnect
  app.render();
  await sleep(150);
  app.stop();
  assert.equal(sent.at(-1), 'clear');
});
