# Keep app-owned Capacitor plugins and native bridge contracts.
-keep class com.finanzas.companion.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}

# Capacitor discovers plugins and bridge implementations reflectively.
-keep class com.getcapacitor.** { *; }
-keep interface com.getcapacitor.** { *; }

# Firebase Messaging uses manifest services and generated component discovery.
-keep class com.google.firebase.messaging.** { *; }
-keep class com.google.firebase.components.** { *; }
-keep class com.google.android.gms.common.internal.safeparcel.SafeParcelable { *; }

# Credential Manager and Google Identity exchange credential objects by runtime type.
-keep class androidx.credentials.** { *; }
-keep class com.google.android.libraries.identity.googleid.** { *; }

# Retain generic signatures and runtime annotations used by Android libraries.
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
