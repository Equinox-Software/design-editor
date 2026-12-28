import org.gradle.api.GradleException
import org.gradle.api.tasks.Sync

plugins {
    id("com.android.application")
}

android {
    namespace = "pxnx.slate"
    compileSdk = 37
    compileSdkMinor = 2

    defaultConfig {
        applicationId = "pxnx.slate"
        minSdk = 24
        targetSdk = 37
        versionCode = 1
        versionName = "0.1.0"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    // The static web build (run `bun run build` in the repository root first)
    // is copied into the APK assets by syncWebAssets below.
    sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("generated/slateAssets"))
}

val distDir = rootProject.layout.projectDirectory.dir("../dist")
val syncWebAssets = tasks.register<Sync>("syncWebAssets") {
    val indexFile = distDir.file("index.html").asFile
    doFirst {
        if (!indexFile.isFile) {
            throw GradleException("dist/index.html is missing - run `bun run build` in the repository root first")
        }
    }
    from(distDir)
    exclude("package/**", "vercel.json")
    into(layout.buildDirectory.dir("generated/slateAssets"))
}

tasks.named("preBuild") {
    dependsOn(syncWebAssets)
}
