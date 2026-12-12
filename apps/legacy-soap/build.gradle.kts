plugins {
    java
    application
}

group = "com.resort"
version = "0.1.0"

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(21)
    }
}

application {
    mainClass = "com.resort.legacy.CageAccountingServer"
}

repositories {
    mavenCentral()
}

dependencies {
    // P0 uses only the JDK HttpServer. P7 replaces it with JAX-WS and adds:
    // implementation("jakarta.jws:jakarta.jws-api:3.0.0")
    // implementation("jakarta.xml.ws:jakarta.xml.ws-api:4.0.2")
    // runtimeOnly("com.sun.xml.ws:jaxws-rt:4.0.3")
}
