import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { apply, countRunningSubagents, name as pluginName } from '../index.js';

function fakeContext() {
  const handlers = new Map();
  const commands = [];
  const routes = [];
  const ctx = {
    logger: { info() {}, warn() {} },
    on(event, handler) {
      handlers.set(event, handler);
      return () => handlers.delete(event);
    },
    effect(factory) {
      return factory();
    },
    inject(_deps, callback) {
      return callback({
        effect(factory) {
          return factory();
        },
        webServer: {
          register(route) {
            routes.push(route);
            return () => {};
          },
        },
      });
    },
    get(service) {
      if (service === 'commands') {
        return {
          register(definition) {
            commands.push(definition);
            return () => {};
          },
        };
      }
      return undefined;
    },
  };
  return { ctx, handlers, commands, routes };
}

test('apply wires the session firehose and registers /notify-kde', () => {
  const { ctx, handlers, commands } = fakeContext();
  apply(ctx, { desktop: false, kdeconnect: false });
  assert.equal(pluginName, 'dsh-notify-kde');
  assert.equal(typeof handlers.get('session/event'), 'function');
  assert.equal(typeof handlers.get('session/disposed'), 'function');
  assert.equal(commands.length, 1);
  assert.equal(commands[0].name, 'notify-kde');
  assert.equal(typeof commands[0].handler, 'function');
});

test('/notify-kde status returns the effective configuration', async () => {
  const { ctx, commands } = fakeContext();
  apply(ctx, { desktop: false, kdeconnect: false, minDurationMs: 1234 });
  const result = await commands[0].handler({ rawInput: 'status' });
  assert.equal(result.kind, 'success');
  assert.match(result.text, /notify-kde/);
  assert.match(result.text, /1234ms/);
});

test('countRunningSubagents is safe without an agents service', async () => {
  const { ctx } = fakeContext();
  assert.equal(await countRunningSubagents(ctx, 's1'), 0);
});

test('/notify-kde ignore persists the preset list', async () => {
  const home = mkdtempSync(join(tmpdir(), 'notify-kde-cmd-'));
  const previous = process.env.DSH_HOME;
  process.env.DSH_HOME = home;
  try {
    const { ctx, commands } = fakeContext();
    apply(ctx, { desktop: false, kdeconnect: false });
    const result = await commands[0].handler({ rawInput: 'ignore aurabot-private aurabot-social' });
    assert.equal(result.kind, 'success');
    const saved = JSON.parse(readFileSync(join(home, 'notify-kde.json'), 'utf8'));
    assert.deepEqual(saved.ignoreAgentPresets, ['aurabot-private', 'aurabot-social']);
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previous;
  }
});

test('apply registers the open-session handoff routes', () => {
  const { ctx, routes } = fakeContext();
  apply(ctx, { desktop: false, kdeconnect: false });
  assert.deepEqual(routes.map((route) => route.path).sort(), [
    '/api/dsh-notify-kde/consumed',
    '/api/dsh-notify-kde/focus',
    '/api/dsh-notify-kde/hello',
    '/api/dsh-notify-kde/pending',
    '/api/dsh-notify-kde/result',
  ]);
});

test('countRunningSubagents reads DSH 0.4 descendant activity without the agent registry', async () => {
  const ctx = {
    get(name) {
      if (name !== 'subagents') return undefined;
      return {
        async listDescendants(root) {
          assert.equal(root, 's1');
          return [
            { kind: 'child', id: 'c1', activity: 'running', hasChildren: false },
            { kind: 'child', id: 'c2', activity: 'inactive', hasChildren: false },
            { kind: 'diagnostic', id: 'c3', reason: 'unavailable' },
          ];
        },
      };
    },
  };
  assert.equal(await countRunningSubagents(ctx, 's1'), 1);
});

test('countRunningSubagents falls back to the live registry for rows without activity', async () => {
  const status = { c1: 'running', c2: 'idle' };
  const ctx = {
    get(name) {
      if (name === 'subagents') {
        return { async listDescendants() { return [{ kind: 'child', id: 'c1' }, { kind: 'child', id: 'c2' }]; } };
      }
      if (name === 'agents') {
        return { get(id) { return { id, status: status[id] } } };
      }
      return undefined;
    },
  };
  assert.equal(await countRunningSubagents(ctx, 's1'), 1);
});
