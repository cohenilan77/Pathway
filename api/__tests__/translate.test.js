import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../translate.js';

const call = async (req) => {
  const res = { statusCode: 200, setHeader() {}, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  await handler({ method: 'POST', headers: {}, body: {}, ...req }, res);
  return res;
};

test('translating needs a signed-in person and a proper request', async () => {
  assert.equal((await call({ method: 'GET' })).statusCode, 405);
  assert.equal((await call({ body: { language: 'Spanish', texts: ['Hi'] } })).statusCode, 401);
  const aiUser = { id: 'translate-test', role: 'candidate' };
  for (const body of [{ language: 'Klingon', texts: ['Hi'] }, { language: 'Spanish', texts: [] }, { language: 'Spanish', texts: [5] }, { language: 'Spanish', texts: Array(41).fill('Hi') }]) {
    assert.equal((await call({ aiUser, body })).statusCode, 400);
  }
  assert.equal((await call({ aiUser, body: { language: 'Spanish', texts: ['a'.repeat(6001)] } })).statusCode, 413);
});

test('text the advisor never said comes back untouched and costs nothing', async () => {
  const res = await call({ aiUser: { id: 'translate-test', role: 'candidate' }, body: { language: 'Spanish', texts: ['Write me an essay'] } });
  assert.deepEqual(res.body, { texts: [null] });
});
