import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from './app.js';
import { BUILD_ID } from './services/build.js';

test('serve /conta.html com BUILD_ID, SITE_URL e assets versionados', async () => {
  const response = await request(createApp()).get('/conta.html');

  assert.equal(response.status, 200);
  assert.match(response.headers['content-type'], /text\/html/);
  assert.equal(response.headers['cache-control'], 'no-cache');
  assert.match(
    response.text,
    new RegExp(`<meta name="build" content="${BUILD_ID}">`)
  );
  assert.match(
    response.text,
    new RegExp(`/js/site/account\\.js\\?v=${BUILD_ID}`)
  );
  assert.match(response.text, /http:\/\/127\.0\.0\.1/);
  assert.doesNotMatch(response.text, /__BUILD_ID__|__SITE_URL__/);
});
