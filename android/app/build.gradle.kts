plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("com.google.gms.google-services")
}

fun requiredEnvironment(name: String): String =
    providers.environmentVariable(name).orNull?.takeIf { it.isNotBlank() }
        ?: throw GradleException("Falta la variable de entorno pública requerida: " + name)

fun quotedBuildConfig(value: String): String =
    "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"") + "\""

val previewSigningNames = listOf(
    "FINANZAS_PREVIEW_KEYSTORE_PATH",
    "FINANZAS_PREVIEW_KEYSTORE_PASSWORD",
    "FINANZAS_PREVIEW_KEY_ALIAS",
    "FINANZAS_PREVIEW_KEY_PASSWORD",
)
val previewSigningValues = previewSigningNames.associateWith { providers.environmentVariable(it).orNull }
val hasPersistentPreviewSigning = previewSigningValues.values.all { !it.isNullOrBlank() }

val productionSigningNames = listOf(
    "FINANZAS_PROD_KEYSTORE_PATH",
    "FINANZAS_PROD_KEYSTORE_PASSWORD",
    "FINANZAS_PROD_KEY_ALIAS",
    "FINANZAS_PROD_KEY_PASSWORD",
)
val productionSigningValues = productionSigningNames.associateWith { providers.environmentVariable(it).orNull }
val hasPersistentProductionSigning = productionSigningValues.values.all { !it.isNullOrBlank() }

val requestedTasks = gradle.startParameter.taskNames
val productionReleaseRequested = requestedTasks.any {
    it.endsWith("assembleRelease", ignoreCase = true) ||
        it.endsWith("bundleRelease", ignoreCase = true)
}
val previewBuildRequested = requestedTasks.any {
    it.endsWith("assembleDebug", ignoreCase = true) ||
        it.endsWith("assemblePreview", ignoreCase = true) ||
        it.endsWith("bundleDebug", ignoreCase = true) ||
        it.endsWith("bundlePreview", ignoreCase = true)
}

if (productionReleaseRequested && !hasPersistentProductionSigning) {
    throw GradleException(
        "Production APK signing is not configured. Set FINANZAS_PROD_KEYSTORE_PATH, " +
            "FINANZAS_PROD_KEYSTORE_PASSWORD, FINANZAS_PROD_KEY_ALIAS and FINANZAS_PROD_KEY_PASSWORD."
    )
}
if (previewBuildRequested && !hasPersistentPreviewSigning) {
    throw GradleException(
        "Preview APK signing is not configured. Set FINANZAS_PREVIEW_KEYSTORE_PATH, " +
            "FINANZAS_PREVIEW_KEYSTORE_PASSWORD, FINANZAS_PREVIEW_KEY_ALIAS and FINANZAS_PREVIEW_KEY_PASSWORD."
    )
}

val versionCodeValue = providers.gradleProperty("finanzas.versionCode").orNull?.toIntOrNull()
    ?: throw GradleException("Define finanzas.versionCode en gradle.properties.")
val versionNameValue = providers.gradleProperty("finanzas.versionName").orNull
    ?.takeIf { it.isNotBlank() }
    ?: throw GradleException("Define finanzas.versionName en gradle.properties.")

val productionSupabaseUrl = providers.environmentVariable("FINANZAS_PROD_SUPABASE_URL").orNull
val productionSupabaseKey = providers.environmentVariable("FINANZAS_PROD_SUPABASE_PUBLISHABLE_KEY").orNull
val previewSupabaseUrl = providers.environmentVariable("FINANZAS_PREVIEW_SUPABASE_URL").orNull
val previewSupabaseKey = providers.environmentVariable("FINANZAS_PREVIEW_SUPABASE_PUBLISHABLE_KEY").orNull
val googleWebClientId = providers.environmentVariable("FINANZAS_GOOGLE_WEB_CLIENT_ID").orNull

if (productionReleaseRequested) {
    requiredEnvironment("FINANZAS_PROD_SUPABASE_URL")
    requiredEnvironment("FINANZAS_PROD_SUPABASE_PUBLISHABLE_KEY")
    requiredEnvironment("FINANZAS_GOOGLE_WEB_CLIENT_ID")
}
if (previewBuildRequested) {
    requiredEnvironment("FINANZAS_PREVIEW_SUPABASE_URL")
    requiredEnvironment("FINANZAS_PREVIEW_SUPABASE_PUBLISHABLE_KEY")
    requiredEnvironment("FINANZAS_GOOGLE_WEB_CLIENT_ID")
}

android {
    sourceSets {
        getByName("test").resources.srcDir("../../tests/fixtures")
    }

    namespace = "com.finanzas.companion"
    compileSdk = 36


    defaultConfig {
        applicationId = "com.finanzas.mobile"
        minSdk = 26
        targetSdk = 36
        versionCode = versionCodeValue
        versionName = versionNameValue

        buildConfigField("String", "SUPABASE_URL", quotedBuildConfig(productionSupabaseUrl.orEmpty()))
        buildConfigField("String", "SUPABASE_PUBLISHABLE_KEY", quotedBuildConfig(productionSupabaseKey.orEmpty()))
        buildConfigField("String", "GOOGLE_WEB_CLIENT_ID", quotedBuildConfig(googleWebClientId.orEmpty()))
    }

    signingConfigs {
        if (hasPersistentPreviewSigning) {
            create("preview") {
                storeFile = file(checkNotNull(previewSigningValues["FINANZAS_PREVIEW_KEYSTORE_PATH"]))
                storePassword = checkNotNull(previewSigningValues["FINANZAS_PREVIEW_KEYSTORE_PASSWORD"])
                keyAlias = checkNotNull(previewSigningValues["FINANZAS_PREVIEW_KEY_ALIAS"])
                keyPassword = checkNotNull(previewSigningValues["FINANZAS_PREVIEW_KEY_PASSWORD"])
            }
        }
        if (hasPersistentProductionSigning) {
            create("production") {
                storeFile = file(checkNotNull(productionSigningValues["FINANZAS_PROD_KEYSTORE_PATH"]))
                storePassword = checkNotNull(productionSigningValues["FINANZAS_PROD_KEYSTORE_PASSWORD"])
                keyAlias = checkNotNull(productionSigningValues["FINANZAS_PROD_KEY_ALIAS"])
                keyPassword = checkNotNull(productionSigningValues["FINANZAS_PROD_KEY_PASSWORD"])
            }
        }
    }

    buildTypes {
        getByName("debug") {
            applicationIdSuffix = ".preview"
            versionNameSuffix = "-preview-debug"
            if (hasPersistentPreviewSigning) signingConfig = signingConfigs.getByName("preview")
            buildConfigField("String", "SUPABASE_URL", quotedBuildConfig(previewSupabaseUrl.orEmpty()))
            buildConfigField("String", "SUPABASE_PUBLISHABLE_KEY", quotedBuildConfig(previewSupabaseKey.orEmpty()))
        }
        create("preview") {
            initWith(getByName("release"))
            // Capacitor subprojects publish debug/release variants, not a custom preview variant.
            matchingFallbacks += listOf("release")
            applicationIdSuffix = ".preview"
            versionNameSuffix = "-preview"
            isDebuggable = false
            isMinifyEnabled = true
            isShrinkResources = true
            if (hasPersistentPreviewSigning) signingConfig = signingConfigs.getByName("preview")
            buildConfigField("String", "SUPABASE_URL", quotedBuildConfig(previewSupabaseUrl.orEmpty()))
            buildConfigField("String", "SUPABASE_PUBLISHABLE_KEY", quotedBuildConfig(previewSupabaseKey.orEmpty()))
            buildConfigField("String", "GOOGLE_WEB_CLIENT_ID", quotedBuildConfig(googleWebClientId.orEmpty()))
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
        getByName("release") {
            isMinifyEnabled = true
            isShrinkResources = true
            if (hasPersistentProductionSigning) signingConfig = signingConfigs.getByName("production")
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    buildFeatures { buildConfig = true }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_21
        targetCompatibility = JavaVersion.VERSION_21
    }
    kotlinOptions { jvmTarget = "21" }

    testOptions { unitTests.isIncludeAndroidResources = false }

    sourceSets {
        getByName("test").resources.srcDir("../../tests/fixtures")
    }
}

val sharedFixtureDirectory = rootProject.projectDir.parentFile.resolve("tests/fixtures")

tasks.withType<org.gradle.api.tasks.testing.Test>().configureEach {
    workingDir = rootProject.projectDir.parentFile
    systemProperty("finanzas.test.fixtures.dir", sharedFixtureDirectory.absolutePath)
}

dependencies {
    implementation(project(":capacitor-android"))
    implementation(project(":capacitor-local-notifications"))
    implementation(project(":capacitor-push-notifications"))
    implementation(platform("com.google.firebase:firebase-bom:34.5.0"))
    implementation("com.google.firebase:firebase-messaging")
    implementation("androidx.biometric:biometric:1.1.0")
    implementation("androidx.core:core-ktx:1.17.0")
    implementation("androidx.appcompat:appcompat:1.7.1")
    implementation("androidx.work:work-runtime-ktx:2.12.0")
    implementation("androidx.credentials:credentials:1.5.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.5.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")
    testImplementation("junit:junit:4.13.2")
}
