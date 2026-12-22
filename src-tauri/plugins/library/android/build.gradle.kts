import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.readmax.library"
    compileSdk = 36

    defaultConfig {
        minSdk = 24
        consumerProguardFiles("consumer-rules.pro")
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }
}

kotlin {
    compilerOptions {
        jvmTarget = JvmTarget.JVM_1_8
    }
}

dependencies {
    // ActivityResult for the folder picker callback; same version as Tauri's dialog plugin.
    implementation("androidx.appcompat:appcompat:1.7.1")
    implementation("androidx.documentfile:documentfile:1.1.0")
    // Custom Tabs: web searches open over the book (WebTab.kt).
    implementation("androidx.browser:browser:1.10.0")
    // Google sign-in for sync: AuthorizationClient (GoogleAuth.kt).
    implementation("com.google.android.gms:play-services-auth:22.0.0")
    implementation(project(":tauri-android"))
    testImplementation("junit:junit:4.13.2")
}
