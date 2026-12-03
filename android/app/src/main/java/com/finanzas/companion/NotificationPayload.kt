package com.finanzas.companion

import org.json.JSONObject

internal fun includeNotificationTextIfConsented(
    target: JSONObject,
    notificationText: String?,
    hasExplicitAiConsent: Boolean
) {
    if (hasExplicitAiConsent && !notificationText.isNullOrBlank()) {
        target.put("notificationText", notificationText)
    }
}
