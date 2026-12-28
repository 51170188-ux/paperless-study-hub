import { expect, it } from 'vitest'
import { isSafeUrl } from '../src/utils/url'

it.each([
  'https://example.org/资料', 'HTTP://localhost:8080', 'obsidian://open?vault=Study', 'anki://x-callback-url/addnote',
])('accepts %s', value => expect(isSafeUrl(value)).toBe(true))

it.each([
  'javascript:alert(1)', '  JaVaScRiPt://example.org', 'java\nscript:alert(1)', 'vbscript:msgbox(1)',
  'data:text/html,<script>alert(1)</script>', 'file:///etc/passwd', 'blob:https://example.org/id',
  'ftp://example.org', '//example.org', 'https://', 'http:///example.org', '/relative', '',
  'https://good.test@bad.test/', 'https:\\evil.test', 'https://example.org\u0000',
])('rejects unsafe or malformed URL %j', value => expect(isSafeUrl(value)).toBe(false))
