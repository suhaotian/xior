import assert from 'node:assert';
import { after, before, describe, it } from 'node:test';
import { stringify, parse } from 'qs';
import { Xior, encodeParams } from 'xior';

import { startServer } from './server';

let close: Function;
const port = 7900;
const baseURL = `http://localhost:${port}`;
before(async () => {
  close = await startServer(port);
});

after(async () => {
  return close(1);
});

describe('encodeParams()', function () {
  it('encode a querystring object', function () {
    assert.strictEqual(encodeParams({ a: 'b' }), 'a=b');
    assert.strictEqual(encodeParams({ a: 1 }), 'a=1');
    assert.strictEqual(encodeParams({ a: 1, b: 2 }), 'a=1&b=2');
    assert.strictEqual(encodeParams({ a: 'A_Z' }), 'a=A_Z');
    assert.strictEqual(encodeParams({ a: '€' }), 'a=%E2%82%AC');
    assert.strictEqual(encodeParams({ a: '' }), 'a=%EE%80%80');
    assert.strictEqual(encodeParams({ a: 'א' }), 'a=%D7%90');
    assert.strictEqual(encodeParams({ a: '𐐷' }), 'a=%F0%90%90%B7');
  });

  it('encodes each query key once, including nested and comma-separated values', () => {
    const params = { 'a b': 'c d', 'k[]': 1, 'x&y': 2, é: 3, 'a%b': { 'x y': 4 } };
    assert.strictEqual(encodeParams(params), stringify(params));
    assert.strictEqual(encodeParams(params, false), stringify(params, { encode: false }));
    assert.strictEqual(
      encodeParams({ 'a b': [1, 2] }, true, null, { arrayFormat: 'comma' }),
      'a%20b=1%2C2'
    );
  });

  it('serializes bigint values without coercing them to numbers', () => {
    assert.strictEqual(encodeParams({ big: BigInt('9007199254740993') }), 'big=9007199254740993');
    assert.strictEqual(
      encodeParams({ ids: [BigInt(1), BigInt(2)] }, true, null, { arrayFormat: 'comma' }),
      'ids=1%2C2'
    );
  });

  it('sends query parameters before the fragment', async () => {
    const instance = Xior.create({ baseURL });
    const params = { 'a b': 'c d' };
    const { data } = await instance.get('/get#part?x', { params });
    assert.deepStrictEqual(data.query, params);
    const response = await instance.get('/get?id=1#part', { params });
    assert.deepStrictEqual(response.data.query, { id: '1', ...params });
  });

  it('encode falsy values', function () {
    assert.strictEqual(encodeParams(undefined), '');
    assert.strictEqual(encodeParams(null), '');
    assert.strictEqual(encodeParams(false), '');
    assert.strictEqual(encodeParams(0), '');
    assert.strictEqual(encodeParams({ a: 0 }, false), 'a=0');
    assert.strictEqual(encodeParams({ a: false, c: [] }, false), 'a=false');
  });

  it('encode with `arrayFormat` options', function () {
    const filter = { a: ['b', 'c'] };
    assert.strictEqual(
      encodeParams(filter, false, null, { arrayFormat: 'indices' }),
      'a[0]=b&a[1]=c'
    );
    assert.strictEqual(
      encodeParams(filter, false, null, { arrayFormat: 'brackets' }),
      'a[]=b&a[]=c'
    );

    assert.strictEqual(encodeParams(filter, false, null, { arrayFormat: 'repeat' }), 'a=b&a=c');
  });

  it('encode with `arrayFormat` and `allowDots: true` options', function () {
    const filter = { a: ['b', 'c'] };
    assert.strictEqual(
      encodeParams(filter, false, null, { arrayFormat: 'indices', allowDots: true }),
      'a[0]=b&a[1]=c'
    );
    assert.strictEqual(
      encodeParams(filter, false, null, { arrayFormat: 'brackets', allowDots: true }),
      'a[]=b&a[]=c'
    );
    assert.strictEqual(
      encodeParams(filter, false, null, { arrayFormat: 'repeat', allowDots: true }),
      'a=b&a=c'
    );
  });

  it('encode nested object', () => {
    const data = { a: 'b', c: [1, 2, 3, { d: [7, 8, 9, { e: 234 }] }] };
    assert.strictEqual(encodeParams(data), stringify(data));
    assert.strictEqual(encodeParams(data, false), stringify(data, { encode: false }));
  });

  it('encode nested object should work with server', async () => {
    const instance = Xior.create({
      baseURL,
      paramsSerializer: encodeParams,
    });
    const params = { a: 'b', c: [1, 2, 3, { d: [7, 8, 9, { e: 234 }] }] };
    const { data } = await instance.get('/get', { params });
    assert.strictEqual(stringify(data.query), stringify(params));
    assert.strictEqual(stringify(data.query), encodeParams(params));
  });

  it('encode object should remove undefined value', () => {
    const data = { a: '1', c: undefined };
    assert.strictEqual(encodeParams(data), `a=1`);
  });

  it('encode nested object should remove undefined value', () => {
    const data = { a: '1', d: { c: undefined } };
    assert.strictEqual(encodeParams(data), `a=1`);
  });

  it('encode nested object should work exactly with server(remove undefined value)', async () => {
    const instance = Xior.create({
      baseURL,
      paramsSerializer: encodeParams,
    });
    const params = { a: 'b', c: undefined, d: { e: undefined } };
    const { data } = await instance.get('/get', { params });
    assert.strictEqual(data.query.hasOwnProperty('a'), true);
    assert.strictEqual(data.query['a'], 'b');
    assert.strictEqual(data.query.hasOwnProperty('c'), false);
    assert.strictEqual(data.query.hasOwnProperty('d'), false);
  });

  it('nested data object should work exactly with server(remove undefined value)', async () => {
    const instance = Xior.create({
      baseURL,
      paramsSerializer: encodeParams,
    });
    const objData = { a: 'b', c: undefined, d: { e: undefined } };
    const { data } = await instance.post('/post', objData);
    assert.strictEqual(data.body.hasOwnProperty('a'), true);
    assert.strictEqual(data.body['a'], 'b');
    assert.strictEqual(data.body.hasOwnProperty('c'), false);
    assert.strictEqual(data.body['d'].hasOwnProperty('e'), false);
  });

  it('encode nested object with `{allowDots: true}`', () => {
    const data = { a: 'b', c: [1, 2, 3, { d: [7, 8, 9, { e: 234 }] }] };
    assert.strictEqual(
      encodeParams(data, false, null, { allowDots: true, arrayFormat: 'repeat' }),
      stringify(data, { encode: false, allowDots: true, arrayFormat: 'repeat' })
    );
    assert.strictEqual(
      encodeParams(data, false, null, { allowDots: true, arrayFormat: 'indices' }),
      stringify(data, { encode: false, allowDots: true, arrayFormat: 'indices' })
    );
    assert.strictEqual(
      encodeParams(data, false, null, { allowDots: true, arrayFormat: 'brackets' }),
      stringify(data, { encode: false, allowDots: true, arrayFormat: 'brackets' })
    );
    assert.strictEqual(
      encodeParams(data, true, null, { allowDots: true, arrayFormat: 'brackets' }),
      stringify(data, { encode: true, allowDots: true, arrayFormat: 'brackets' })
    );
  });

  it('encode nested object with `{allowDots: true}` and with Date value', () => {
    const data = {
      ids: [1, 2, 3],
      dates: [new Date(), new Date()],
      dateFrom: new Date(),
      dateTo: new Date(),
    };

    assert.strictEqual(
      encodeParams(data, false, null, { allowDots: true, arrayFormat: 'repeat' }),
      stringify(data, { encode: false, allowDots: true, arrayFormat: 'repeat' })
    );
    assert.strictEqual(
      encodeParams(data, false, null, { allowDots: true, arrayFormat: 'indices' }),
      stringify(data, { encode: false, allowDots: true, arrayFormat: 'indices' })
    );
    assert.strictEqual(
      encodeParams(data, false, null, { allowDots: true, arrayFormat: 'brackets' }),
      stringify(data, { encode: false, allowDots: true, arrayFormat: 'brackets' })
    );
    assert.strictEqual(
      encodeParams(data, true, null, { allowDots: true, arrayFormat: 'brackets' }),
      stringify(data, { encode: true, allowDots: true, arrayFormat: 'brackets' })
    );
  });

  it('encode nested object should work with server with `{allowDots: true}`', async () => {
    const instance = Xior.create({
      baseURL,
      paramsSerializer: (params: any) =>
        encodeParams(params, true, null, {
          allowDots: false,
          arrayFormat: 'indices',
          serializeDate: (date) => date.toISOString(),
        }),
    });
    const params = { a: 'b', c: [1, 2, 3, { d: [7, 8, 9, { e: 234, d: new Date() }] }] };
    const { data } = await instance.get('/get', { params });
    assert.strictEqual(encodeParams(data.query), stringify(data.query));
    // assert.strictEqual(stringify(data.query), stringify(params));
    // assert.strictEqual(stringify(data.query), encodeParams(params));
  });

  it('encode with illegal date should not throw error', () => {
    encodeParams({ d: new Date('illegal') });
  });

  describe('arrayFormat: comma', () => {
    it('should format array with comma separation', () => {
      const result = stringify({ a: ['b', 'c'] }, { arrayFormat: 'comma' });
      assert.strictEqual(result, 'a=b%2Cc');
      assert.strictEqual(
        result,
        encodeParams({ a: ['b', 'c'] }, true, null, { arrayFormat: 'comma' })
      );
    });

    it('should handle single element', () => {
      const result = stringify({ a: ['b'] }, { arrayFormat: 'comma' });
      assert.strictEqual(result, 'a=b');
      assert.strictEqual(result, encodeParams({ a: ['b'] }, true, null, { arrayFormat: 'comma' }));
    });

    it('should handle many elements', () => {
      const result = stringify({ a: ['b', 'c', 'd', 'e'] }, { arrayFormat: 'comma' });
      assert.strictEqual(result, 'a=b%2Cc%2Cd%2Ce');
      assert.strictEqual(
        result,
        encodeParams({ a: ['b', 'c', 'd', 'e'] }, true, null, { arrayFormat: 'comma' })
      );
    });

    it('should handle nested object', () => {
      const result = stringify({ a: { b: ['c', 'd'] } }, { arrayFormat: 'comma' });
      assert.strictEqual(result, 'a%5Bb%5D=c%2Cd');
      assert.strictEqual(
        result,
        encodeParams({ a: { b: ['c', 'd'] } }, true, null, { arrayFormat: 'comma' })
      );
    });

    it('should handle nested object 2', () => {
      assert.strictEqual(
        'items=%7B%22id%22%3A1%7D%2C%7B%22id%22%3A2%7D',
        encodeParams({ items: [{ id: 1 }, { id: 2 }] }, true, null, { arrayFormat: 'comma' })
      );
    });
  });
});
