# Backend Engineering Test Task - TestPay

This repository contains my submission for the backend engineering test task. It implements a secure billing management API built with NestJS and TypeORM, alongside a minimal single-page frontend for testing the API flows.

## Screenshots
![Frontend Interface](screenshot.png)
![Swagger UI](screenshot1.png)

## Technology Stack
- **Framework**: NestJS (Node.js)
- **Database**: PostgreSQL mapped with TypeORM
- **Authentication**: JWT-based HTTP-Only cookies utilizing `passport-jwt`
- **Infrastructure**: Fully Dockerized (App + Postgres via Docker Compose)

## Architectural Decisions
- **Data Integrity & Concurrency**: Financial operations (deposits and transfers) are wrapped in TypeORM QueryRunner transactions. Pessimistic row-level locking (`SELECT ... FOR UPDATE`) is utilized to strictly prevent race conditions during concurrent balance modifications.
- **RESTful Principles**: Clean controller-service separation. Input validation is strictly enforced via `class-validator` DTOs. Responses are explicitly mapped to Response DTOs in the service layer to prevent accidental sensitive data exposure (e.g., omitting password hashes or internal IDs).
- **Asynchronous Webhooks**: Webhook delivery for successful transactions is decoupled from the main database transaction block using `@nestjs/event-emitter`. This ensures external API latency or failures never block or inadvertently roll back critical database state.
- **Role-Based Access Control**: Unified `@Roles()` guard decorators differentiate authorization boundaries between standard Clients and Admin oversight endpoints.

## How to Run Locally

1. Create your environment configuration:
   ```bash
   cp .env.example .env
   ```
2. Provide a valid url for the `WEBHOOK_URL` parameter inside `.env` (e.g., from webhook.site) to capture event payloads.
3. Start the containerized application:
   ```bash
   docker-compose up -d --build
   ```

*Note: TypeORM handles schema synchronization automatically upon startup. An initial admin account is seeded automatically using the variables configured in your `.env`.*

## Endpoints
- **Swagger Documentation**: `http://localhost:3000/api/docs`
- **Client Test UI**: `http://localhost:3000`
