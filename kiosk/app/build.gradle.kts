plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.homehub.kiosk"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.homehub.kiosk"
        minSdk = 23 // Android 6, what most cheap photo frames run
        // Deliberately old. Apps that target Android 10 (29) or later may not switch Wi-Fi on or off or
        // reconnect it, which the Wi-Fi watchdog depends on. Fine for an app that's sideloaded.
        targetSdk = 28
        versionCode = 3
        versionName = "1.2"
    }

    // A fixed key checked into the repo so every CI build is signed the same way and a new APK
    // installs over the old one (adb install -r). It's only for sideloading onto your own frame.
    signingConfigs {
        getByName("debug") {
            storeFile = file("homehub-kiosk.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
    }
    buildTypes {
        getByName("debug") {
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}
