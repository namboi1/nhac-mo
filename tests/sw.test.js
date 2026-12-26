import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

/** Chạy sw.js trong môi trường giả. Đồng hồ chờ được rút ngắn để test nhanh. */
function worker({ saved = {}, fetch }) {
  const handlers = {};
  const put = [];
  vm.runInNewContext(code, {
    self: { addEventListener: (name, fn) => { handlers[name] = fn; } },
    location: { origin: 'https://app.test' },
    caches: { match: async (r) => saved[new URL(r.url).pathname], open: async () => ({ put: async (r) => put.push(r.url) }) },
    setTimeout: (fn) => setTimeout(fn, 5), clearTimeout, URL, AbortController, Response, Request, fetch,
  });
  return {
    put,
    get(path, ids = {}) {
      let answer;
      handlers.fetch({ request: new Request(`https://app.test${path}`), respondWith: (r) => { answer = r; }, waitUntil() {}, ...ids });
      return answer;
    },
  };
}
const hanging = (calls = []) => (request, { signal }) => {
  calls.push(new URL(request.url).pathname);
  return new Promise((_, reject) => { signal.addEventListener('abort', () => reject(signal.reason)); });
};

test('có mạng: dùng bản mới và lưu lại', async () => {
  const sw = worker({ saved: { '/': new Response('cũ') }, fetch: async () => new Response('mới') });
  assert.equal(await (await sw.get('/')).text(), 'mới');
  assert.equal(sw.put.length, 1);
});

test('mạng treo: mở bằng bản đã lưu, các file đi kèm không phải chờ', async () => {
  const calls = [];
  const sw = worker({ saved: { '/': new Response('trang'), '/app.js': new Response('mã') }, fetch: hanging(calls) });
  assert.equal(await (await sw.get('/', { clientId: '', resultingClientId: 'x' })).text(), 'trang');
  assert.equal(await (await sw.get('/app.js', { clientId: 'x' })).text(), 'mã');
  assert.deepEqual(calls, ['/']);
});

test('chưa có bản lưu thì chờ mạng, không tự bỏ cuộc', async () => {
  const slow = (_, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason));
    setTimeout(() => resolve(new Response('chậm')), 40);
  });
  assert.equal(await (await worker({ fetch: slow }).get('/')).text(), 'chậm');
});
