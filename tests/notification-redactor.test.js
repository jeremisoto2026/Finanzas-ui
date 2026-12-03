import test from 'node:test'
import assert from 'node:assert/strict'
import { redactNotificationText } from '../supabase/functions/_shared/redact-notification.js'

import fixtures from './fixtures/notifications/notification-redaction.json' with { type: 'json' }

test('notification redactor removes sensitive data and preserves transaction amounts/direction', () => {
  for (const fixture of fixtures) {
    assert.equal(
      redactNotificationText(fixture.input, { redactPeople: fixture.redactPeople }),
      fixture.expected,
      fixture.input,
    )
  }
})
