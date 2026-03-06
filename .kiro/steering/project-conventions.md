---
inclusion: auto
---

# Project Conventions

Generic conventions shared across all project types. These apply universally regardless of whether a Tech Overlay is loaded. When a Tech Overlay is active, its guidelines take precedence for technology-specific concerns; these conventions cover everything else.

## Documentation Structure

The `.kiro/` directory is the central location for all workflow artifacts:

```
.kiro/
├── steering/                    # Steering files (workflow rules)
│   ├── autonomous-dev-workflow.md
│   ├── autonomous-spec-workflow.md
│   ├── project-conventions.md
│   └── tech-overlays/           # Technology-specific overlays
│       ├── react-spa.md
│       ├── microfrontend.md
│       ├── nestjs.md
│       └── java-spring.md
├── specs/                       # Specification artifacts (per feature)
│   ├── README.md                # Centralized spec tracking
│   └── {feature-name}/
│       ├── requirements.md
│       ├── design.md
│       ├── tasks.md
│       └── .config.kiro         # Spec metadata (JSON)
├── hooks/                       # IDE automation hooks
├── scripts/                     # Utility scripts
├── templates/                   # Templates for new specs
├── knowledge/                   # Project-specific knowledge base
└── guides/                      # Developer guides
```

## Documentation Language

- All code, comments, variable names, and identifiers: **English**.
- All commit messages: **English**.
- All documentation (requirements, design, tasks, README): **English**.
- Communication with the developer: **in their language** (respond in the same language the developer uses).

## File Naming Conventions

| File Type | Convention | Example |
|-----------|-----------|---------|
| Components (React) | PascalCase | `UserProfile.tsx` |
| Hooks (React) | camelCase with `use` prefix | `useAuth.ts` |
| Utilities / Helpers | camelCase | `formatDate.ts` |
| Types / Interfaces | camelCase | `userTypes.ts` |
| Schemas (validation) | camelCase with `.schema` suffix | `user.schema.ts` |
| Controllers (NestJS) | kebab-case with `.controller` suffix | `user-profile.controller.ts` |
| Services (NestJS) | kebab-case with `.service` suffix | `user-profile.service.ts` |
| Modules (NestJS) | kebab-case with `.module` suffix | `user-profile.module.ts` |
| DTOs | kebab-case with `.dto` suffix | `create-user.dto.ts` |
| Unit tests | Same as source with `.test` suffix | `formatDate.test.ts` |
| Integration tests | Same as source with `.integration.test` suffix | `user.integration.test.ts` |
| E2E tests | kebab-case with `.e2e.test` suffix | `user-flow.e2e.test.ts` |
| Property tests | kebab-case with `.property.test` suffix | `user-validation.property.test.ts` |
| Config files | kebab-case or dotfile convention | `vite.config.ts`, `.eslintrc.js` |
| Java classes | PascalCase | `UserProfileService.java` |
| Java tests | PascalCase with `Test` suffix | `UserProfileServiceTest.java` |
| Java integration tests | PascalCase with `IT` suffix | `UserProfileIT.java` |
| CSS / SCSS modules | camelCase with `.module` suffix | `userProfile.module.css` |
| Constants files | camelCase | `apiEndpoints.ts` |
| Markdown docs | kebab-case | `getting-started.md` |

## Code Naming Conventions

| Element | Convention | Example |
|---------|-----------|---------|
| Variables | camelCase | `userName`, `itemCount` |
| Boolean variables | camelCase with `is`/`has`/`can`/`should` prefix | `isActive`, `hasPermission`, `canEdit` |
| Constants | UPPER_SNAKE_CASE | `MAX_RETRY_COUNT`, `API_BASE_URL` |
| Functions | camelCase, verb-first | `getUserById`, `calculateTotal` |
| Event handlers | camelCase with `handle` prefix | `handleSubmit`, `handleClick` |
| Callback props | camelCase with `on` prefix | `onClick`, `onSubmit`, `onChange` |
| Classes | PascalCase | `UserService`, `OrderRepository` |
| Interfaces (TypeScript) | PascalCase, no `I` prefix | `UserProfile`, `OrderItem` |
| Interfaces (Java ports) | PascalCase with `I` prefix for ports | `IUserRepository`, `IOrderService` |
| Enums | PascalCase (name), UPPER_SNAKE_CASE (values) | `enum UserRole { ADMIN, EDITOR, VIEWER }` |
| Type aliases | PascalCase | `UserId`, `OrderStatus` |
| Generic type params | Single uppercase letter or PascalCase | `T`, `TResult`, `TEntity` |
| React components | PascalCase | `UserCard`, `NavigationBar` |
| React hooks | camelCase with `use` prefix | `useAuth`, `useFetchData` |
| NestJS decorators | Follow framework convention | `@Controller()`, `@Injectable()` |
| Java packages | lowercase dot-separated | `com.company.feature.domain` |
| Java annotations | Follow framework convention | `@RestController`, `@Service` |

## API Naming Conventions

| Element | Convention | Example |
|---------|-----------|---------|
| REST endpoints | kebab-case, plural nouns | `/api/v1/user-profiles` |
| REST path params | camelCase | `/api/v1/users/:userId` |
| Query parameters | camelCase | `?pageSize=10&sortBy=name` |
| Request body fields | camelCase | `{ "firstName": "John", "lastName": "Doe" }` |
| Response body fields | camelCase | `{ "userId": "123", "createdAt": "..." }` |
| HTTP methods | Standard REST verbs | GET (list/read), POST (create), PUT (replace), PATCH (update), DELETE (remove) |
| API versioning | URL path prefix | `/api/v1/`, `/api/v2/` |

## Database Naming Conventions

| Element | Convention | Example |
|---------|-----------|---------|
| Table names | snake_case, plural | `user_profiles`, `order_items` |
| Column names | snake_case | `first_name`, `created_at` |
| Primary keys | `id` or `{table}_id` | `id`, `user_id` |
| Foreign keys | `{referenced_table}_id` | `user_id`, `order_id` |
| Index names | `idx_{table}_{columns}` | `idx_users_email` |
| Migration files | Timestamp prefix | `20240115_create_users_table` |

## Environment Variables

| Convention | Example |
|-----------|---------|
| UPPER_SNAKE_CASE | `DATABASE_URL`, `API_SECRET_KEY` |
| Prefix by service/context | `DB_HOST`, `REDIS_PORT`, `AUTH_JWT_SECRET` |
| Boolean values as `true`/`false` | `ENABLE_CACHE=true` |

## Git Conventions

### Branch Naming

| Type | Pattern | Example |
|------|---------|---------|
| Feature | `feature/{spec-name}` | `feature/user-authentication` |
| Bugfix | `fix/{issue-description}` | `fix/login-redirect-loop` |
| Hotfix | `hotfix/{issue-description}` | `hotfix/critical-auth-bypass` |
| Chore | `chore/{description}` | `chore/update-dependencies` |
| Release | `release/{version}` | `release/1.2.0` |

### Conventional Commits

Format: `type(scope): description`

| Type | Usage |
|------|-------|
| `feat` | New feature or functionality |
| `fix` | Bug fix |
| `test` | Adding or updating tests |
| `docs` | Documentation changes |
| `refactor` | Code refactoring (no behavior change) |
| `chore` | Maintenance tasks, dependency updates |
| `wip` | Work in progress (partial commits during pipeline) |
| `style` | Code style changes (formatting, no logic change) |
| `perf` | Performance improvements |
| `ci` | CI/CD configuration changes |

Rules:
- Scope is the spec name or module name: `feat(user-auth): add login endpoint`.
- Description is lowercase, imperative mood, no period at end.
- Keep the subject line under 72 characters.
- Use the body for detailed explanations when needed.

## General Principles

1. **Clarity over brevity.** A longer, descriptive name is always better than a short, ambiguous one. `getUserProfileById` over `getUser`.
2. **Consistency.** Once a naming pattern is established in the codebase, follow it everywhere. Do not mix conventions.
3. **English only.** All identifiers, comments, documentation, and commits must be in English.
4. **No abbreviations.** Use full words unless the abbreviation is universally understood (`id`, `url`, `api`, `dto`, `http`).
5. **No generic names.** Avoid `data`, `info`, `item`, `thing`, `stuff`, `temp`, `result` as standalone names. Be specific: `userData`, `orderInfo`, `cartItem`.
6. **Single responsibility.** Each file, function, class, and module should have one clear purpose.
7. **Explicit over implicit.** Prefer explicit type annotations, explicit return types, explicit error handling.
8. **No magic numbers or strings.** Extract to named constants.
9. **Fail fast.** Validate inputs at boundaries (API controllers, form handlers) and throw early.
10. **Document the "why", not the "what".** Code should be self-documenting for "what"; comments explain "why" a decision was made.
