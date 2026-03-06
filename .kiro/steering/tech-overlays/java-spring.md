---
inclusion: fileMatch
fileMatchPattern: "**/*.java"
---

# Java Spring Boot Tech Overlay

Technology-specific guidelines for Java Spring Boot backend projects following Hexagonal Architecture by bounded context. This overlay is loaded automatically when `projectType` is `java-spring` in Config_Kiro.

## Naming Conventions

| Element | Convention | Example |
|---------|-----------|---------|
| Packages | Reverse domain, lowercase, dot-separated | `com.company.userprofile.domain` |
| Classes | PascalCase | `UserProfileService` |
| Interfaces (ports) | PascalCase, descriptive name | `UserRepository`, `EmailSender` |
| Adapter implementations | PascalCase with `Impl` or technology suffix | `UserJpaRepository`, `SmtpEmailSender` |
| DTOs (request) | PascalCase + `Request` suffix | `CreateUserRequest` |
| DTOs (response) | PascalCase + `Response` suffix | `UserProfileResponse` |
| DTOs (general) | PascalCase + `Dto` suffix | `UserSummaryDto` |
| Entities (JPA) | PascalCase + `Entity` suffix | `UserEntity` |
| Domain models | PascalCase (no suffix) | `User`, `Order` |
| Value objects | PascalCase (no suffix) | `Email`, `Money`, `Address` |
| Enums | PascalCase (name), UPPER_SNAKE_CASE (values) | `UserRole.ADMIN` |
| Constants | UPPER_SNAKE_CASE | `MAX_LOGIN_ATTEMPTS` |
| Test classes | PascalCase + `Test` suffix | `UserProfileServiceTest` |
| Integration test classes | PascalCase + `IT` suffix | `UserProfileIT` |
| Configuration classes | PascalCase + `Config` suffix | `SecurityConfig`, `JpaConfig` |
| Exception classes | PascalCase + `Exception` suffix | `UserNotFoundException` |
| Controller classes | PascalCase + `Controller` suffix | `UserProfileController` |
| Service classes | PascalCase + `Service` suffix | `UserProfileService` |
| Repository interfaces | PascalCase + `Repository` suffix | `UserRepository` |

### Method Naming

| Type | Convention | Example |
|------|-----------|---------|
| Getters | `get` prefix (or accessor for records) | `getName()`, `user.name()` |
| Setters | `set` prefix (avoid — prefer immutability) | `setName()` |
| Boolean methods | `is`/`has`/`can` prefix | `isActive()`, `hasPermission()` |
| Factory methods | `of`/`from`/`create` prefix | `Email.of("a@b.com")`, `User.create()` |
| Finder methods | `findBy` prefix | `findByEmail()`, `findAllByStatus()` |
| Command methods | Verb-first | `createUser()`, `deleteOrder()` |

## Folder Structure

```
src/main/java/com/company/{project}/
├── {feature}/                           # Bounded context (feature module)
│   ├── domain/                          # Domain layer — ZERO Spring imports
│   │   ├── model/                       # Domain entities, value objects, aggregates
│   │   │   ├── User.java
│   │   │   ├── Email.java               # Value object
│   │   │   └── UserRole.java            # Enum
│   │   ├── port/
│   │   │   ├── in/                      # Inbound ports (use case interfaces)
│   │   │   │   └── CreateUserUseCase.java
│   │   │   └── out/                     # Outbound ports (repository/client interfaces)
│   │   │       └── UserRepository.java
│   │   ├── service/                     # Domain services (pure business logic)
│   │   │   └── UserValidationService.java
│   │   └── exception/                   # Domain exceptions
│   │       └── UserNotFoundException.java
│   ├── application/                     # Application layer — orchestration
│   │   └── service/
│   │       └── UserProfileService.java  # Implements inbound ports, @Service
│   ├── adapter/                         # Adapter layer — framework-specific
│   │   ├── in/
│   │   │   └── web/                     # Inbound web adapters
│   │   │       ├── UserProfileController.java   # @RestController
│   │   │       ├── CreateUserRequest.java       # Request DTO (Java record)
│   │   │       └── UserProfileResponse.java     # Response DTO (Java record)
│   │   └── out/
│   │       └── persistence/             # Outbound persistence adapters
│   │           ├── UserJpaRepository.java       # Implements UserRepository port
│   │           ├── UserEntity.java              # JPA entity
│   │           └── UserJpaMapper.java           # Entity ↔ Domain mapper
│   └── {Feature}ModuleConfig.java       # Spring @Configuration for this module
├── shared/                              # Cross-cutting concerns
│   ├── config/                          # Global configuration
│   │   ├── SecurityConfig.java
│   │   ├── JpaConfig.java
│   │   └── WebConfig.java
│   ├── exception/                       # Global exception handling
│   │   └── GlobalExceptionHandler.java  # @ControllerAdvice
│   └── security/                        # Security utilities
│       └── JwtTokenProvider.java
├── Application.java                     # @SpringBootApplication entry point
src/main/resources/
├── application.yml                      # Default configuration
├── application-dev.yml                  # Dev profile
├── application-prod.yml                 # Production profile
└── db/migration/                        # Flyway/Liquibase migrations
    └── V1__create_users_table.sql
src/test/java/com/company/{project}/
├── {feature}/
│   ├── domain/
│   │   └── model/
│   │       └── UserTest.java            # Domain unit tests
│   ├── application/
│   │   └── service/
│   │       └── UserProfileServiceTest.java  # Service unit tests (Mockito)
│   ├── adapter/
│   │   ├── in/web/
│   │   │   └── UserProfileControllerTest.java  # @WebMvcTest
│   │   └── out/persistence/
│   │       └── UserJpaRepositoryIT.java        # @DataJpaTest integration
│   └── UserProfileIT.java              # Full integration test (@SpringBootTest)
```

## Architectural Pattern

**Hexagonal Architecture by Bounded Context.**

### Layer Rules

#### Domain Layer (`domain/`)
- **ZERO Spring dependencies.** No `@Service`, `@Component`, `@Autowired`, or any `org.springframework.*` imports. Pure Java.
- Contains domain models (entities, value objects, enums), port interfaces, domain services, and domain exceptions.
- Domain models encapsulate business rules and invariants.
- Value objects are immutable — use Java records or final fields with no setters.
- Domain services contain logic that spans multiple entities.
- Port interfaces define contracts only — no implementation.

#### Ports (`domain/port/`)
- **Inbound ports (`in/`):** Define use cases the application exposes.
  ```java
  public interface CreateUserUseCase {
      User execute(CreateUserCommand command);
  }
  ```
- **Outbound ports (`out/`):** Define external dependencies the domain needs.
  ```java
  public interface UserRepository {
      Optional<User> findById(UUID id);
      User save(User user);
      void deleteById(UUID id);
      boolean existsByEmail(Email email);
  }
  ```

#### Application Layer (`application/`)
- Application services implement inbound ports.
- Annotated with `@Service` and `@Transactional` where appropriate.
- They orchestrate domain objects and call outbound ports.
- They receive outbound ports via **constructor injection**.

```java
@Service
@Transactional
public class UserProfileService implements CreateUserUseCase {
    private final UserRepository userRepository;

    public UserProfileService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    public User execute(CreateUserCommand command) {
        // orchestration logic
    }
}
```

#### Adapter Layer (`adapter/`)
- **Inbound adapters (`in/web/`):** `@RestController` classes that translate HTTP requests into domain commands.
- **Outbound adapters (`out/persistence/`):** Repository implementations using JPA/Spring Data. They implement outbound port interfaces and map between JPA entities and domain models.
- Adapters contain all Spring-specific code.

#### Dependency Direction
```
Controllers → Application Services → Domain (Models + Ports)
                                          ↑
Outbound Adapters (JPA Repos) ────────────┘ (implement outbound ports)
```

Dependencies always point inward toward the domain. The domain never depends on Spring or JPA.

## Testing Tools and Patterns

| Tool | Purpose |
|------|---------|
| JUnit 5 | Test framework |
| Mockito | Mocking for unit tests |
| AssertJ | Fluent assertions |
| @SpringBootTest | Full integration tests |
| @WebMvcTest + MockMvc | Controller slice tests |
| @DataJpaTest | Repository slice tests |
| TestContainers | Real database for integration tests |
| Spring Test | Test utilities and context management |

### Testing Strategy

1. **Domain unit tests:** Test domain models, value objects, and domain services with plain JUnit + AssertJ. No Spring context needed. These are the fastest tests.
   ```java
   @Test
   void shouldRejectInvalidEmail() {
       assertThatThrownBy(() -> Email.of("invalid"))
           .isInstanceOf(IllegalArgumentException.class);
   }
   ```

2. **Application service tests:** Test with Mockito-mocked outbound ports. Verify orchestration logic.
   ```java
   @ExtendWith(MockitoExtension.class)
   class UserProfileServiceTest {
       @Mock private UserRepository userRepository;
       @InjectMocks private UserProfileService service;
   }
   ```

3. **Controller slice tests:** Use `@WebMvcTest` + `MockMvc` to test HTTP layer in isolation.
   ```java
   @WebMvcTest(UserProfileController.class)
   class UserProfileControllerTest {
       @Autowired private MockMvc mockMvc;
       @MockBean private CreateUserUseCase createUserUseCase;
   }
   ```

4. **Repository integration tests:** Use `@DataJpaTest` with TestContainers for real database testing.
   ```java
   @DataJpaTest
   @Testcontainers
   class UserJpaRepositoryIT {
       @Container
       static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:15");
   }
   ```

5. **Full integration tests:** Use `@SpringBootTest` with TestContainers for end-to-end flow testing.

## Technology-Specific Guidelines

### Dependency Injection

1. **Constructor injection only.** No `@Autowired` on fields or setters. Spring auto-detects single-constructor injection.
   ```java
   // Correct — constructor injection, no @Autowired needed
   @Service
   public class UserProfileService {
       private final UserRepository userRepository;

       public UserProfileService(UserRepository userRepository) {
           this.userRepository = userRepository;
       }
   }
   ```
2. All injected fields must be `private final`.
3. Use `@RequiredArgsConstructor` (Lombok) only if the team has agreed on Lombok usage.

### DTOs with Java Records

Use Java records for all DTOs — they are immutable, concise, and generate `equals`/`hashCode`/`toString` automatically.

```java
public record CreateUserRequest(
    @NotBlank String name,
    @Email @NotBlank String email,
    @NotNull UserRole role
) {}

public record UserProfileResponse(
    UUID id,
    String name,
    String email,
    UserRole role,
    Instant createdAt
) {}
```

### Bean Validation

1. Use Jakarta Bean Validation annotations (`@NotBlank`, `@Email`, `@Size`, `@NotNull`, etc.) on request DTOs.
2. Spring automatically validates `@RequestBody` parameters when `@Valid` or `@Validated` is used.
3. Validate at the controller boundary — the domain layer assumes valid data.

```java
@PostMapping
public ResponseEntity<UserProfileResponse> createUser(
    @Valid @RequestBody CreateUserRequest request
) { ... }
```

### Exception Handling with @ControllerAdvice

Use a global exception handler to map domain exceptions to HTTP responses:

```java
@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(UserNotFoundException.class)
    public ResponseEntity<ErrorResponse> handleNotFound(UserNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
            .body(new ErrorResponse(ex.getMessage()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> handleValidation(MethodArgumentNotValidException ex) {
        // Map field errors to response
    }
}
```

### Spring Profiles

1. Use `application.yml` for shared defaults.
2. Use `application-dev.yml` for local development (H2, debug logging).
3. Use `application-prod.yml` for production (real DB, minimal logging).
4. Activate profiles via `SPRING_PROFILES_ACTIVE` environment variable.
5. Never put secrets in YAML files — use environment variables or a secrets manager.

### Database Migrations

1. Use **Flyway** (preferred) or **Liquibase** for schema migrations.
2. Migration files follow the naming convention: `V{version}__{description}.sql` (Flyway) or changelog format (Liquibase).
3. Migrations are forward-only — never edit an existing migration.
4. Store migrations in `src/main/resources/db/migration/`.

### Logging

1. Use **SLF4J** with Logback (Spring Boot default).
2. Declare loggers as: `private static final Logger log = LoggerFactory.getLogger(ClassName.class);`
3. Or use Lombok's `@Slf4j` annotation if Lombok is adopted.
4. Log levels: `ERROR` for failures, `WARN` for recoverable issues, `INFO` for important events, `DEBUG` for development details.
5. Use structured logging with MDC for correlation IDs.
6. Never log sensitive data (passwords, tokens, PII).

### API Design

1. Use `@RestController` with `@RequestMapping` for base paths.
2. Return `ResponseEntity<T>` for explicit HTTP status control.
3. Use plural nouns for resource endpoints: `/api/v1/users`, `/api/v1/orders`.
4. Version APIs via URL path: `/api/v1/`, `/api/v2/`.
5. Use appropriate HTTP status codes:
   - `201 Created` for POST that creates a resource.
   - `204 No Content` for DELETE.
   - `200 OK` for GET and PUT.
   - `400 Bad Request` for validation errors.
   - `404 Not Found` for missing resources.
   - `409 Conflict` for duplicate/conflict errors.

### Security

1. Use Spring Security for authentication and authorization.
2. Configure security in a `@Configuration` class with `SecurityFilterChain`.
3. Use method-level security (`@PreAuthorize`) for fine-grained access control.
4. JWT-based authentication for REST APIs.
5. CORS configuration in `WebConfig` or `SecurityConfig`.
