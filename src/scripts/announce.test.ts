import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { INDEXNOW_KEY, announceBody } from './site/announce.ts';

test('an announcement names our own pages once, and the key the site really serves', () => {
	const body = announceBody(['https://docsera.app/doctor/A1', 'https://docsera.app/doctor/A1', 'https://evil.example/x', 'https://docsera.app/_gen/doctor/A1.html', 'https://docsera.app/doctors/%D8%AE/'])!;
	assert.deepEqual(body.urlList, ['https://docsera.app/doctor/A1', 'https://docsera.app/doctors/%D8%AE/']);
	assert.equal(body.keyLocation, `https://docsera.app/${INDEXNOW_KEY}.txt`);
	assert.match(INDEXNOW_KEY, /^[0-9a-f]{32}$/);
	assert.equal(readFileSync(new URL(`../../public/${INDEXNOW_KEY}.txt`, import.meta.url), 'utf8'), INDEXNOW_KEY);
	assert.equal(announceBody([]), null);
	assert.equal(announceBody(['https://evil.example/x']), null);
	assert.equal(announceBody(Array.from({ length: 900 }, (_, i) => `https://docsera.app/doctor/T${i}`))!.urlList.length, 500);
});
