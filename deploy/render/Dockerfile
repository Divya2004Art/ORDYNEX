FROM maven:3.9-eclipse-temurin-21-alpine AS inventory-build

WORKDIR /build
COPY inventory-service/pom.xml .
COPY inventory-service/src ./src
RUN mvn clean package -DskipTests -B

FROM node:24-alpine AS frontend-build

WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM eclipse-temurin:21-jre-jammy AS java-runtime

FROM python:3.12-slim-bookworm

ENV JAVA_HOME=/opt/java/openjdk
ENV PATH="${JAVA_HOME}/bin:${PATH}"
ENV PYTHONUNBUFFERED=1
ENV MALLOC_ARENA_MAX=2

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       nginx curl tini ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY --from=java-runtime /opt/java/openjdk /opt/java/openjdk

WORKDIR /opt/ordynex

COPY --from=inventory-build /build/target/*.jar inventory.jar

COPY --from=frontend-build /build/dist /usr/share/nginx/html

COPY deploy/demo/runtime-config.readonly.js /usr/share/nginx/html/runtime-config.js

COPY deploy/render/nginx.conf /etc/nginx/nginx.conf

WORKDIR /opt/ordynex/order

COPY order-service-python/requirements.txt .

RUN pip install --no-cache-dir -r requirements.txt

COPY order-service-python/app ./app
COPY order-service-python/alembic ./alembic
COPY order-service-python/alembic.ini .

COPY deploy/render/start.sh /opt/ordynex/start.sh

RUN sed -i 's/\r$//' /opt/ordynex/start.sh \
    && chmod +x /opt/ordynex/start.sh

EXPOSE 10000

ENTRYPOINT ["/usr/bin/tini", "--", "/opt/ordynex/start.sh"]
