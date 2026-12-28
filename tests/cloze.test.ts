import { expect, it } from 'vitest'
import { maskCloze, parseCloze } from '../src/utils/cloze'

it('parses basic cloze and surrounding text', () => {
  expect(parseCloze('复习{{c1::关键词}}。')).toEqual([
    { type: 'text', text: '复习' }, { type: 'cloze', index: 1, answer: '关键词' }, { type: 'text', text: '。' },
  ])
})
it('handles adjacent blanks, repeated indices, line breaks and hints', () => {
  const source = '{{c1::甲}}{{c12::乙::提示}}\n{{c1::丙}}'
  expect(maskCloze(source)).toBe('[…][提示]\n[…]')
  expect(maskCloze(source, 1)).toBe('[…]乙\n[…]')
  expect(maskCloze(source, 12)).toBe('甲[提示]\n丙')
})
it('keeps malformed syntax as plain text', () => {
  const text = '{{c0::无效}} {{c1:: }} {{c2::未结束'
  expect(parseCloze(text)).toEqual([{ type: 'text', text }])
  expect(parseCloze('')).toEqual([])
})
