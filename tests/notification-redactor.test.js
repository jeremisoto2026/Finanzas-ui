import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { redactNotificationText } from '../supabase/functions/_shared/redact-notification.js'

const fixtures = JSON.parse(await readFile(new URL('./fixtures/notifications/notification-redaction.json', import.meta.url), 'utf8'))

test('notification redactor removes sensitive data and preserves transaction amounts/direction', () => {
  for (const fixture of fixtures) {
    assert.equal(
      redactNotificationText(fixture.input, { redactPeople: fixture.redactPeople }),
      fixture.expected,
      fixture.input,
    )
  }
})
