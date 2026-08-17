import { describe, expect, it } from 'vitest'
import { isSafeHttpUrl } from './url'

describe('isSafeHttpUrl', () => {
  it.each([
    'https://maps.app.goo.gl/abc123',
    'http://example.com/a?b=c#d',
    'https://www.google.com/maps/place/%E6%9D%B1%E4%BA%AC%E9%A7%85',
  ])('放行正常的 http(s) 連結：%s', (url) => {
    expect(isSafeHttpUrl(url)).toBe(true)
  })

  it.each([
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
  ])('擋掉會造成 XSS 或讀本機檔的 scheme：%s', (url) => {
    expect(isSafeHttpUrl(url)).toBe(false)
  })

  it.each(['not-a-url', '', null, undefined])('不是合法網址就不渲染成連結：%s', (url) => {
    expect(isSafeHttpUrl(url)).toBe(false)
  })
})
