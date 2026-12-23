// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Control Tablet – Wand-Tablet-App (Vollbild-Dashboard, Aktivierungswort, Bildschirm an/aus)
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "de.niko.homecontrol.tablet"
    compileSdk = 37

    defaultConfig {
        applicationId = "de.niko.homecontrol.tablet"
        minSdk = 29
        targetSdk = 37
        versionCode = 1
        versionName = "0.3.8"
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
    implementation("androidx.activity:activity-compose:1.13.0")
    implementation("androidx.core:core-ktx:1.20.0")
    implementation("com.squareup.okhttp3:okhttp:5.5.1")
}
