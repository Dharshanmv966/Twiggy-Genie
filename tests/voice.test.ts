import { expect, test } from 'vitest'
import { canSendDraft, recognition } from '../web/voice.js'

test('voice drafts cannot send checkout approval, even after edits or punctuation', () => {
  for (const answer of ['yes', ' YES! ', 'Yes.', 'yes?']) {
    expect(canSendDraft(answer, true)).toBe(false)
    expect(canSendDraft(answer, false)).toBe(true)
  }
  expect(canSendDraft('two vegetarian meals', true)).toBe(true)
  expect(canSendDraft(' ', true)).toBe(false)
  expect(canSendDraft('a'.repeat(651), true)).toBe(false)
})

test('mic is optional and recognises both browser API spellings', () => {
  class Mock {}
  expect(recognition({})).toBeUndefined()
  expect(recognition({ webkitSpeechRecognition: Mock })).toBe(Mock)
  expect(recognition({ SpeechRecognition: Mock })).toBe(Mock)
})
