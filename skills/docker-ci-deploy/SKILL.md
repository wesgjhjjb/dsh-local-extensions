---
name: docker-ci-deploy
description: Containerize applications and automate deployment pipelines using multi-stage Dockerfiles, Compose, GitHub Actions CI/CD, healthchecks, and reverse-proxy TLS.
---

# Docker & CI/CD Deployment

Use this skill when packaging services for production, writing Dockerfiles/Compose stacks, or setting up CI/CD pipelines.

## Standards
1. **Dockerfiles**:
   - Use multi-stage builds, pinned base image tags, non-root runtime user, and `.dockerignore`.
   - Separate dependency install layer from app source copy for cache efficiency.
2. **Compose & Secrets**:
   - Define explicit `healthcheck`, `restart: unless-stopped`, named volumes, and internal networks.
   - Bind internal services to `127.0.0.1` or private Docker networks; expose only TLS reverse proxy (Caddy/Nginx) on 80/443.
   - Pass credentials via Docker secrets or `.env` excluded from git/archives.
3. **CI/CD (GitHub Actions)**:
   - Run lint, typecheck, unit tests, and container build before push/deploy.
   - Pin third-party Actions by commit SHA or major version; verify artifact checksums.
