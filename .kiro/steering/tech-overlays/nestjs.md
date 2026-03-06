---
inclusion: fileMatch
fileMatchPattern: "**/*.ts"
---

# NestJS Tech Overlay

Technology-specific guidelines for NestJS backend projects following Hexagonal Architecture. This overlay is loaded automatically when `projectType` is `nestjs` in Config_Kiro.

## Naming Conventions

| Element | Convention | Example |
|---------|-----------|---------|
| Module files | kebab-case with `.module` suffix | `user-profile.module.ts` |
| Controller files | kebab-case with `.controller` suffix | `user-profile.controller.ts` |
| Service files | kebab-case with `.service` suffix | `user-profile.service.ts` |
| Repository files | kebab-case with `.repository` suffix | `user-profile.repository.ts` |
| DTO files | kebab-case with `.dto` suffix | `create-user.dto.ts` |
| Entity files | kebab-case with `.entity` suffix | `user.entity.ts` |
| Port interfaces | kebab-case with `.port` suffix | `user-repository.port.ts` |
| Guard files | kebab-case with `.guard` suffix | `auth.guard.ts` |
| Interceptor files | kebab-case with `.interceptor` suffix | `logging.interceptor.ts` |
| Filter files | kebab-case with `.filter` suffix | `http-exception.filter.ts` |
| Pipe files | kebab-case with `.pipe` suffix | `validation.pipe.ts` |
| Decorator files | kebab-case with `.decorator` suffix | `current-user.decorator.ts` |
| Unit test files | Same name with `.spec.ts` or `.test.ts` suffix | `user-profile.service.test.ts` |
| Integration test files | kebab-case with `.integration.test.ts` suffix | `user-profile.integration.test.ts` |
| E2E test files | kebab-case with `.e2e.test.ts` suffix | `user-profile.e2e.test.ts` |

### Class Naming

| Element | Convention | Example |
|---------|-----------|---------|
| Modules | PascalCase + `Module` suffix | `UserProfileModule` |
| Controllers | PascalCase + `Controller` suffix | `UserProfileController` |
| Services (application) | PascalCase + `Service` suffix | `UserProfileService` |
| Domain services | PascalCase + `DomainService` suffix | `UserValidationDomainService` |
| Repositories (adapter) | PascalCase + `Repository` suffix | `UserPrismaRepository` |
| Port interfaces (inbound) | `I` prefix + PascalCase + `UseCase` suffix | `ICreateUserUseCase` |
| Port interfaces (outbound) | `I` prefix + PascalCase + `Repository`/`Client` suffix | `IUserRepository`, `IEmailClient` |
| DTOs | PascalCase + `Dto` suffix | `CreateUserDto`, `UserResponseDto` |
| Entities | PascalCase (no suffix) | `User`, `Order` |
| Value objects | PascalCase (no suffix) | `Email`, `Money` |
| Guards | PascalCase + `Guard` suffix | `JwtAuthGuard` |
| Filters | PascalCase + `Filter` suffix | `HttpExceptionFilter` |
| Interceptors | PascalCase + `Interceptor` suffix | `LoggingInterceptor` |

## Folder Structure

```
src/
├── modules/                         # Feature modules (bounded contexts)
│   └── {feature}/
│       ├── domain/                  # Domain layer — ZERO NestJS imports
│       │   ├── entities/            # Domain entities and aggregates
│       │   │   └── user.entity.ts
│       │   ├── value-objects/       # Value objects
│       │   │   └── email.ts
│       │   ├── services/            # Domain services (pure business logic)
│       │   │   └── user-validation.domain-service.ts
│       │   ├── errors/              # Domain-specific errors
│       │   │   └── user-not-found.error.ts
│       │   └── ports/               # Port interfaces
│       │       ├── inbound/         # Inbound ports (use cases)
│       │       │   └── create-user.use-case.port.ts
│       │       └── outbound/        # Outbound ports (repositories, clients)
│       │           └── user-repository.port.ts
│       ├── application/             # Application layer — orchestration
│       │   └── services/
│       │       └── user-profile.service.ts   # Implements inbound ports
│       ├── adapters/                # Adapter layer — framework-specific
│       │   ├── inbound/             # Inbound adapters (controllers, resolvers)
│       │   │   └── user-profile.controller.ts
│       │   └── outbound/            # Outbound adapters (repositories, clients)
│       │       └── user-prisma.repository.ts
│       ├── dto/                     # Data Transfer Objects
│       │   ├── create-user.dto.ts
│       │   └── user-response.dto.ts
│       └── user-profile.module.ts   # NestJS module wiring
├── shared/                          # Shared infrastructure
│   ├── config/                      # Configuration module
│   │   └── app-config.module.ts
│   ├── database/                    # Database configuration
│   │   └── prisma.service.ts
│   ├── filters/                     # Global exception filters
│   │   └── http-exception.filter.ts
│   ├── guards/                      # Global guards
│   │   └── jwt-auth.guard.ts
│   ├── interceptors/                # Global interceptors
│   │   └── logging.interceptor.ts
│   ├── decorators/                  # Custom decorators
│   │   └── current-user.decorator.ts
│   └── pipes/                       # Global pipes
│       └── validation.pipe.ts
├── app.module.ts                    # Root module
└── main.ts                          # Application entry point
```

## Architectural Pattern

**Hexagonal Architecture (Ports and Adapters).**

### Layer Rules

#### Domain Layer (`domain/`)
- **ZERO NestJS imports.** No `@Injectable()`, no `@nestjs/*` packages. Pure TypeScript.
- Contains entities, value objects, domain services, domain errors, and port interfaces.
- Entities encapsulate business rules and invariants.
- Value objects are immutable and validated on creation.
- Domain services contain logic that doesn't belong to a single entity.
- Port interfaces define contracts — they do NOT contain implementation.

#### Ports (`domain/ports/`)
- **Inbound ports:** Define use cases the application exposes. Implemented by application services.
  ```typescript
  // create-user.use-case.port.ts
  export interface ICreateUserUseCase {
    execute(command: CreateUserCommand): Promise<User>;
  }
  ```
- **Outbound ports:** Define external dependencies the domain needs. Implemented by outbound adapters.
  ```typescript
  // user-repository.port.ts
  export interface IUserRepository {
    findById(id: string): Promise<User | null>;
    save(user: User): Promise<User>;
    delete(id: string): Promise<void>;
  }
  ```

#### Application Layer (`application/`)
- Application services implement inbound ports.
- They orchestrate domain objects and call outbound ports.
- They are decorated with `@Injectable()` — this is the boundary where NestJS enters.
- They receive outbound port interfaces via constructor injection (using NestJS DI tokens).

#### Adapter Layer (`adapters/`)
- **Inbound adapters:** Controllers, GraphQL resolvers, message handlers. They translate HTTP/external requests into domain commands and call application services.
- **Outbound adapters:** Repository implementations (Prisma, TypeORM), HTTP clients, message publishers. They implement outbound port interfaces.
- Adapters contain all framework-specific code.

#### Dependency Direction
```
Controllers → Application Services → Domain (Entities + Ports)
                                          ↑
Outbound Adapters (Repositories) ─────────┘ (implement outbound ports)
```

Dependencies always point inward toward the domain. The domain never depends on adapters or NestJS.

### NestJS Module Wiring

```typescript
// user-profile.module.ts
@Module({
  controllers: [UserProfileController],
  providers: [
    UserProfileService,
    {
      provide: 'IUserRepository',       // DI token for outbound port
      useClass: UserPrismaRepository,   // Outbound adapter implementation
    },
  ],
  exports: [UserProfileService],
})
export class UserProfileModule {}
```

## Testing Tools and Patterns

| Tool | Purpose |
|------|---------|
| Vitest or Jest | Unit and integration test runner |
| @nestjs/testing | NestJS testing utilities (Test.createTestingModule) |
| Supertest | HTTP E2E testing |
| MSW or custom mocks | External service mocking |

### Testing Strategy

1. **Domain unit tests:** Test entities, value objects, and domain services in pure TypeScript. No NestJS test utilities needed. These are the fastest and most valuable tests.
2. **Application service tests:** Test application services with mocked outbound ports. Use `Test.createTestingModule` to wire DI with mock implementations.
3. **Controller tests:** Test controllers with mocked application services. Verify HTTP status codes, request validation, response shapes.
4. **Integration tests:** Test the full module with real database (use test containers or in-memory DB). Verify the complete flow from controller to database.
5. **E2E tests:** Test the full application with Supertest. Start the NestJS app, send HTTP requests, assert responses.

### Mocking Outbound Ports

```typescript
// In tests, provide mock implementations of outbound ports
const module = await Test.createTestingModule({
  providers: [
    UserProfileService,
    {
      provide: 'IUserRepository',
      useValue: {
        findById: vi.fn(),
        save: vi.fn(),
        delete: vi.fn(),
      },
    },
  ],
}).compile();
```

## Technology-Specific Guidelines

### Dependency Injection

1. **Use constructor injection exclusively.** No property injection, no method injection.
2. **Use string tokens for port interfaces.** NestJS cannot inject TypeScript interfaces directly — use string tokens (e.g., `'IUserRepository'`) or `Symbol` tokens.
3. **Register all providers in the module.** Never use `@Global()` unless absolutely necessary.

### Validation

1. **Use `class-validator` decorators** on all DTOs.
2. **Enable `ValidationPipe` globally** in `main.ts`:
   ```typescript
   app.useGlobalPipes(new ValidationPipe({
     whitelist: true,
     forbidNonWhitelisted: true,
     transform: true,
   }));
   ```
3. **Validate at the adapter boundary** (controllers). The domain layer assumes valid data.

### Authentication and Authorization

1. Use **Guards** for authentication (`@UseGuards(JwtAuthGuard)`).
2. Use **Guards or decorators** for authorization (role-based, permission-based).
3. Extract the current user with a custom decorator (`@CurrentUser()`).
4. Never put auth logic in services — keep it in the adapter layer.

### Controllers (Thin Controllers)

1. Controllers should be **thin** — they only:
   - Validate input (via ValidationPipe + DTOs).
   - Call the application service.
   - Map the result to a response DTO.
2. No business logic in controllers.
3. Use appropriate HTTP status codes and decorators (`@HttpCode`, `@Header`).

### Configuration

1. Use `@nestjs/config` with `ConfigModule.forRoot()`.
2. Define configuration schemas with `class-validator` or Joi.
3. Access config via `ConfigService` injection — never use `process.env` directly.
4. Use `.env` files for local development, environment variables for production.

### Error Handling

1. Use **exception filters** (`@Catch()`) for global error handling.
2. Define domain-specific error classes that extend `Error`.
3. Map domain errors to HTTP exceptions in the controller or a filter:
   - `UserNotFoundError` → `NotFoundException` (404)
   - `DuplicateEmailError` → `ConflictException` (409)
   - `InvalidInputError` → `BadRequestException` (400)
4. Never expose internal error details to the client in production.

### Database (Prisma / TypeORM)

1. Database access is **always behind a port interface** (`IUserRepository`).
2. The ORM-specific implementation lives in `adapters/outbound/`.
3. Use Prisma as the default ORM. If TypeORM is used, follow the same port/adapter pattern.
4. Database migrations are managed by the ORM's migration tool.
5. Never import Prisma/TypeORM in the domain layer.

### Logging

1. Use NestJS built-in `Logger` or a structured logging library (e.g., `pino`).
2. Log at appropriate levels: `error` for failures, `warn` for recoverable issues, `log`/`info` for important events, `debug` for development.
3. Include correlation IDs in logs for request tracing.
4. Never log sensitive data (passwords, tokens, PII).
