package com.finanzas.companion

import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "BalanceWidget")
class BalanceWidgetPlugin : Plugin() {
    @PluginMethod
    fun update(call: PluginCall) {
        val amount = call.getString("amountText")?.trim().orEmpty()
        if (amount.isEmpty() || amount.length > 40) {
            call.reject("El importe del widget no es válido.")
            return
        }
        val updated = call.getString("updatedText")?.trim().orEmpty()
        BalanceWidgetStore(context).save(amount, updated)
        BalanceWidgetProvider.refreshAll(context)
        call.resolve()
    }

    @PluginMethod
    fun clear(call: PluginCall) {
        BalanceWidgetStore(context).clear()
        BalanceWidgetProvider.refreshAll(context)
        call.resolve()
    }
}
