---
inclusion: fileMatch
fileMatchPattern: "**/*.tsx"
---

# React SPA Tech Overlay

Technology-specific guidelines for React Single Page Application projects. This overlay is loaded automatically when `projectType` is `react-spa` in Config_Kiro.

## Naming Conventions

| Element | Convention | Example |
|---------|-----------|---------|
| Component files | PascalCase `.tsx` | `UserProfile.tsx` |
| Component directories | PascalCase | `UserProfile/` |
| Hook files | camelCase with `use` prefix `.ts` | `useAuth.ts` |
| Utility files | camelCase `.ts` | `formatCurrency.ts` |
| Type files | camelCase `.ts` | `userTypes.ts` |
| Test files | Same name with `.test.tsx` or `.test.ts` | `UserProfile.test.tsx` |
| E2E test files | kebab-case `.e2e.test.ts` | `user-flow.e2e.test.ts` |
| Style modules | camelCase `.module.css` or `.module.scss` | `userProfile.module.css` |
| Context files | PascalCase with `Context` suffix | `AuthContext.tsx` |
| Service files | camelCase with `.service` suffix | `user.service.ts` |
| Schema files | camelCase with `.schema` suffix | `user.schema.ts` |
| Constant files | camelCase | `apiEndpoints.ts` |
| Index barrels | `index.ts` per feature directory | `index.ts` |

### Component Naming

- Components: PascalCase matching the file name — `UserProfile` in `UserProfile.tsx`.
- Props interfaces: Component name + `Props` suffix — `UserProfileProps`.
- Hooks: `use` prefix + descriptive name — `useUserProfile`, `usePagination`.
- Context: PascalCase + `Context` suffix — `AuthContext`, `ThemeContext`.
- Provider: PascalCase + `Provider` suffix — `AuthProvider`, `ThemeProvider`.

## Folder Structure

```
src/
├── components/              # Shared/reusable UI components
│   ├── Button/
│   │   ├── Button.tsx
│   │   ├── Button.test.tsx
│   │   ├── Button.module.css
│   │   └── index.ts
│   └── Modal/
├── features/                # Feature modules (domain-specific)
│   ├── auth/
│   │   ├── components/      # Feature-specific components
│   │   ├── hooks/           # Feature-specific hooks
│   │   ├── services/        # API calls for this feature
│   │   ├── types/           # Feature-specific types
│   │   └── index.ts         # Public API barrel export
│   └── users/
├── hooks/                   # Shared custom hooks
│   ├── useDebounce.ts
│   └── usePagination.ts
├── services/                # Shared API service layer
│   ├── api.ts               # Base API client (axios/fetch wrapper)
│   └── user.service.ts
├── utils/                   # Pure utility functions
│   ├── formatDate.ts
│   └── validators.ts
├── types/                   # Shared TypeScript types
│   ├── api.ts
│   └── common.ts
├── assets/                  # Static assets (images, fonts, icons)
├── styles/                  # Global styles, theme, CSS variables
│   ├── global.css
│   └── variables.css
├── routes/                  # Route definitions and guards
│   ├── AppRouter.tsx
│   └── ProtectedRoute.tsx
├── contexts/                # React Context providers
│   └── AuthContext.tsx
├── App.tsx                  # Root application component
├── main.tsx                 # Application entry point
└── vite-env.d.ts            # Vite type declarations
```

### Feature Module Structure

Each feature in `features/` is self-contained:
- `components/` — UI components specific to this feature.
- `hooks/` — Custom hooks for this feature's logic.
- `services/` — API calls and data fetching for this feature.
- `types/` — TypeScript interfaces and types for this feature.
- `index.ts` — Barrel export exposing only the public API.

Only import from a feature via its `index.ts`. Never reach into a feature's internal files from outside.

## Architectural Pattern

**Component-based architecture with feature modules.**

### State Management Strategy

| State Type | Solution | When to Use |
|-----------|----------|-------------|
| Local component state | `useState`, `useReducer` | UI state, form inputs, toggles |
| Shared UI state | React Context + `useContext` | Theme, auth status, locale |
| Complex shared state | Zustand or Redux Toolkit | Large-scale state with many consumers |
| Server state | React Query (TanStack Query) | API data fetching, caching, sync |
| URL state | React Router `useSearchParams` | Filters, pagination, sort params |
| Form state | React Hook Form | Complex forms with validation |

### Key Architectural Rules

1. **Context + hooks for simple shared state.** Start with Context. Only introduce Zustand/Redux when Context causes performance issues or the state graph becomes complex.
2. **React Query for all server state.** Never store API responses in local state or Context. Use React Query for fetching, caching, invalidation, and optimistic updates.
3. **React Router for routing.** Use `createBrowserRouter` with lazy-loaded routes. Protect routes with guard components.
4. **Feature isolation.** Features should not import from each other directly. Use shared services or events for cross-feature communication.

## Testing Tools and Patterns

| Tool | Purpose |
|------|---------|
| Vitest | Unit and integration test runner |
| React Testing Library (RTL) | Component testing — render, query, interact |
| MSW (Mock Service Worker) | API mocking for tests and development |
| Playwright | End-to-end browser testing |
| @testing-library/user-event | Simulating realistic user interactions |

### Testing Guidelines

- **Unit tests:** Test hooks, utilities, and pure functions in isolation. File pattern: `*.test.ts`.
- **Component tests:** Test components with RTL. Render, interact, assert on DOM output. File pattern: `*.test.tsx`.
- **Integration tests:** Test feature flows with mocked APIs (MSW). File pattern: `*.integration.test.tsx`.
- **E2E tests:** Test critical user journeys with Playwright against a running dev server. File pattern: `*.e2e.test.ts`.

### Testing Principles

1. Test behavior, not implementation. Query by role, label, or text — never by CSS class or test ID unless necessary.
2. Avoid testing implementation details (internal state, private methods).
3. Mock at the network boundary (MSW), not at the module level.
4. Each test should be independent — no shared mutable state between tests.
5. Use `screen` from RTL for all queries.
6. Prefer `userEvent` over `fireEvent` for realistic interaction simulation.

## Technology-Specific Guidelines

### Core Stack

- **Build tool:** Vite.
- **Language:** TypeScript in strict mode (`"strict": true` in tsconfig.json).
- **UI library:** React 18+ with functional components only.
- **Routing:** React Router v6+.
- **Styling:** CSS Modules, Tailwind CSS, or styled-components (follow existing project convention).

### Component Guidelines

1. **Functional components only.** No class components.
2. **Composition over prop drilling.** Use Context, render props, or compound components to avoid passing props through many levels.
3. **TypeScript strict mode.** All components must have typed props. No `any` types unless absolutely unavoidable (and documented).
4. **Explicit return types** on hooks and utility functions.
5. **No inline styles** unless dynamic. Use CSS Modules or the project's styling solution.
6. **Memoization:** Use `React.memo`, `useMemo`, and `useCallback` only when there's a measured performance need — not by default.

### Accessibility Requirements

1. Use semantic HTML elements (`button`, `nav`, `main`, `section`, `article`, `header`, `footer`).
2. All interactive elements must be keyboard accessible.
3. All images must have `alt` text.
4. Form inputs must have associated `label` elements.
5. Use ARIA attributes only when semantic HTML is insufficient.
6. Color contrast must meet WCAG AA standards.
7. Focus management for modals, dialogs, and dynamic content.

### Performance Guidelines

1. Lazy-load routes with `React.lazy` and `Suspense`.
2. Code-split large features at the route level.
3. Use React Query's caching to avoid redundant API calls.
4. Optimize images (WebP, lazy loading, proper sizing).
5. Avoid unnecessary re-renders — profile with React DevTools before optimizing.

### Error Handling

1. Use Error Boundaries for component-level error catching.
2. Handle API errors in React Query's `onError` callbacks or error states.
3. Display user-friendly error messages — never expose raw error objects to the UI.
4. Log errors to a monitoring service in production.
