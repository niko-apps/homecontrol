// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
pluginManagement {
    repositories { google(); mavenCentral(); gradlePluginPortal() }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories { google(); mavenCentral() }
}
rootProject.name = "HomeControl"
include(":app")
include(":tablet")
