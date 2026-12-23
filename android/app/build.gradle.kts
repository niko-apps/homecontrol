// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}
// Firebase (Anrufe aufs Handy) nur, wenn die Datei aus der Firebase-Konsole da ist.
if (file("google-services.json").exists()) apply(plugin = "com.google.gms.google-services")

android {
    namespace = "de.niko.homecontrol"
    compileSdk = 37

    defaultConfig {
        applicationId = "de.niko.homecontrol"
        minSdk = 29
        targetSdk = 37
        versionCode = 1
        versionName = "0.1"
    }
    buildTypes {
        release { isMinifyEnabled = false }
    }
    buildFeatures { compose = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2026.09.00"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.activity:activity-compose:1.13.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.11.1")
    implementation("androidx.core:core-ktx:1.20.0")
    implementation("androidx.fragment:fragment-ktx:1.9.2")
    implementation("androidx.biometric:biometric:1.4.0")
    implementation("com.squareup.okhttp3:okhttp:5.5.1")
    implementation(platform("com.google.firebase:firebase-bom:35.3.0"))
    implementation("com.google.firebase:firebase-messaging")
}
