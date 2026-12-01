# Multi-stage Dockerfile for Render Deployment (Java 21 + Spring Boot 3.3)
FROM maven:3.9.9-eclipse-temurin-21-alpine AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -B dependency:go-offline
COPY src ./src
RUN mvn -B clean package -DskipTests

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=build /app/target/*.jar app.jar
EXPOSE 8080
# Tuned for 512MB Render container: SerialGC + capped Heap/Metaspace/CodeCache/ThreadStacks (~80MB+ safety margin against OOM)
ENTRYPOINT ["java", \
  "-XX:+UseContainerSupport", \
  "-XX:+UseSerialGC", \
  "-Xms96m", \
  "-Xmx240m", \
  "-XX:MaxMetaspaceSize=128m", \
  "-XX:ReservedCodeCacheSize=48m", \
  "-Xss512k", \
  "-Dserver.port=${PORT:8080}", \
  "-jar", "app.jar"]
