---
inclusion: fileMatch
fileMatchPattern: "**/*.tsx"
---

# Microfrontend Tech Overlay

Technology-specific guidelines for Microfrontend projects using Module Federation. This overlay is loaded automatically when `projectType` is `microfrontend` in Config_Kiro. It extends the React SPA conventions with Module Federation-specific patterns.

## Naming Conventions

All React SPA naming conventions apply (PascalCase components, camelCase hooks with `use` prefix, etc.), plus:

| Element | Convention | Example |
|---------|-----------|---------|
| Remote app directories | kebab-case | `user-profile-remote/` |
| Shell app directory | `shell-app/` | `shell-app/` |
| Remote module names | kebab-case | `user-profile`, `order-management` |
| Exposed component files | PascalCase `.tsx` | `UserDashboard.tsx` |
| Federation config | `federation.config.ts` or in `vite.config.ts` | `vite.config.ts` |
| Shared library wrappers | camelCase with `shared` prefix | `sharedAuth.ts` |
| Remote entry files | `remoteEntry.js` (auto-generated) | `remoteEntry.js` |
| Bootstrap files | `bootstrap.tsx` | `bootstrap.tsx` |

## Folder Structure

### Shell Application

```
shell-app/
├── src/
│   ├── components/              # Shell-specific shared components
│   │   ├── AppShell/            # Main layout wrapper
│   │   ├── Navigation/          # Global navigation
│   │   ├── ErrorBoundary/       # Remote loading error boundary
│   │   └── RemoteLoader/        # Dynamic remote loading component
│   ├── features/                # Shell-owned features (if any)
│   ├── hooks/
│   │   └── useRemoteModule.ts   # Hook for dynamic remote loading
│   ├── services/
│   │   └── api.ts
│   ├── routes/
│   │   └── AppRouter.tsx        # Central routing with remote lazy routes
│   ├── contexts/
│   │   ├── AuthContext.tsx       # Shared auth context
│   │   └── ThemeContext.tsx      # Shared theme context
│   ├── types/
│   │   ├── remotes.d.ts         # Type declarations for remote modules
│   │   └── shared.ts            # Shared type contracts
│   ├── styles/
│   ├── App.tsx
│   ├── bootstrap.tsx            # Async bootstrap for Module Federation
│   └── main.tsx                 # Entry point (imports bootstrap)
├── vite.config.ts               # Vite config with federation plugin (host)
├── tsconfig.json
└── package.json
```

### Remote Application

```
{remote-name}/
├── src/
│   ├── components/              # Remote-specific components
│   ├── features/                # Feature modules within this remote
│   │   └── {feature}/
│   │       ├── components/
│   │       ├── hooks/
│   │       ├── services/
│   │       ├── types/
│   │       └── index.ts
│   ├── hooks/
│   ├── services/
│   ├── types/
│   ├── exposed/                 # Components exposed via Module Federation
│   │   ├── UserDashboard.tsx    # Exposed to shell
│   │   └── index.ts             # Barrel export of exposed modules
│   ├── styles/
│   ├── App.tsx                  # Standalone app wrapper (for dev mode)
│   ├── bootstrap.tsx            # Async bootstrap
│   └── main.tsx                 # Entry point
├── vite.config.ts               # Vite config with federation plugin (remote)
├── tsconfig.json
└── package.json
```

## Architectural Pattern

**Component-based architecture with Module Federation.**

The shell application acts as the host that orchestrates remote micro-applications. Each remote is an independently deployable React application that exposes specific components or features to the shell.

### Architecture Layers

1. **Shell (Host):** Owns the layout, navigation, routing, and shared contexts (auth, theme). Loads remotes dynamically.
2. **Remotes:** Self-contained React applications that expose components. Each remote can run standalone for development.
3. **Shared Libraries:** React, ReactDOM, and other common dependencies configured as singletons to avoid duplication.
4. **Contracts:** Shared TypeScript interfaces that define the API between shell and remotes.

## Module Federation Guidelines

### Shell (Host) Configuration

```typescript
// vite.config.ts (shell-app)
import federation from "@originjs/vite-plugin-federation";

export default defineConfig({
  plugins: [
    react(),
    federation({
      name: "shell",
      remotes: {
        "user-profile": "http://localhost:3001/assets/remoteEntry.js",
        "order-management": "http://localhost:3002/assets/remoteEntry.js",
      },
      shared: ["react", "react-dom", "react-router-dom"],
    }),
  ],
});
```

### Remote Configuration

```typescript
// vite.config.ts (remote)
import federation from "@originjs/vite-plugin-federation";

export default defineConfig({
  plugins: [
    react(),
    federation({
      name: "user-profile",
      filename: "remoteEntry.js",
      exposes: {
        "./UserDashboard": "./src/exposed/UserDashboard.tsx",
        "./UserSettings": "./src/exposed/UserSettings.tsx",
      },
      shared: ["react", "react-dom", "react-router-dom"],
    }),
  ],
});
```

### Exposed and Consumed Modules

- **Exposed modules** live in the `src/exposed/` directory of each remote.
- Each exposed module must be a self-contained component with its own error boundary.
- Exposed modules receive shared context (auth, theme) from the shell via React Context.
- **Consumed modules** are imported in the shell using dynamic imports with error handling.

### Shared Dependencies Configuration

| Dependency | Singleton | Required Version | Reason |
|-----------|-----------|-----------------|--------|
| `react` | Yes | Match across all apps | Single React instance required |
| `react-dom` | Yes | Match across all apps | Must pair with React |
| `react-router-dom` | Yes | Match across all apps | Single router instance |
| Other shared libs | Case-by-case | Compatible range | Evaluate per library |

Rules for shared dependencies:
1. React and ReactDOM **must** be singletons — multiple instances cause hooks to break.
2. React Router **must** be a singleton — the shell owns the router, remotes use it.
3. Keep the shared dependency list minimal — only share what's truly needed across boundaries.
4. Pin compatible version ranges to avoid runtime mismatches.

### Async Bootstrap Pattern

Every application (shell and remotes) must use the async bootstrap pattern:

```typescript
// main.tsx — thin entry point
import("./bootstrap");

// bootstrap.tsx — actual app initialization
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

This ensures Module Federation has time to resolve shared dependencies before the app initializes.

### Graceful Remote Loading Errors

Always wrap remote module imports with error boundaries and fallback UI:

```typescript
// Shell: loading a remote component
const UserDashboard = React.lazy(() => import("user-profile/UserDashboard"));

function RemoteUserDashboard() {
  return (
    <ErrorBoundary fallback={<RemoteLoadError name="User Dashboard" />}>
      <Suspense fallback={<LoadingSpinner />}>
        <UserDashboard />
      </Suspense>
    </ErrorBoundary>
  );
}
```

Never let a remote failure crash the shell. Each remote boundary must handle:
- Network errors (remote unreachable).
- Module resolution errors (exposed module not found).
- Runtime errors within the remote component.

## Testing Tools and Patterns

| Tool | Purpose |
|------|---------|
| Vitest | Unit and integration test runner |
| React Testing Library (RTL) | Component testing |
| MSW (Mock Service Worker) | API mocking |
| Playwright | End-to-end testing across shell + remotes |
| @testing-library/user-event | Realistic user interaction simulation |

### Testing Strategy for Microfrontends

1. **Unit tests per remote:** Each remote has its own test suite. Test exposed components in isolation.
2. **Integration tests per remote:** Test feature flows within a single remote using MSW.
3. **Integrated E2E tests:** Use Playwright to test the full shell + remotes together. Start all dev servers, then run E2E against the shell URL.
4. **Contract tests:** Verify that exposed module interfaces match what the shell expects. Use TypeScript shared types as the contract.

### Standalone Development

Each remote must be runnable standalone for development:
- `cd {remote-name} && {pm} dev` starts the remote as an independent app.
- The standalone `App.tsx` wraps exposed components with mock contexts (auth, theme) for local development.
- This enables developers to work on a remote without running the full shell.

## Technology-Specific Guidelines

### Core Stack

- **Build tool:** Vite with `@originjs/vite-plugin-federation`.
- **Language:** TypeScript in strict mode.
- **UI library:** React 18+ with functional components only.
- **Routing:** React Router v6+ — shell owns the router, remotes use `useNavigate`/`useParams`.

### Key Rules

1. **Async bootstrap is mandatory.** Every app (shell and remote) must use the `main.tsx` → `bootstrap.tsx` pattern.
2. **Graceful degradation for remote failures.** The shell must never crash due to a remote being unavailable.
3. **Standalone dev mode for each remote.** Every remote must be independently runnable.
4. **Shared dependencies as singletons.** React, ReactDOM, and React Router must be configured as singletons in all federation configs.
5. **Type contracts for exposed modules.** Define shared TypeScript interfaces for all exposed component props.
6. **No direct remote-to-remote imports.** Remotes communicate only through the shell (via shared context or events).
7. **Independent deployment.** Each remote must be deployable without redeploying the shell or other remotes.
8. **Version compatibility.** All apps must use compatible versions of shared dependencies.

### State Management

- **Shell-owned state:** Auth, theme, user preferences — provided via React Context from the shell.
- **Remote-local state:** Feature-specific state stays within the remote. Use React Query for server state.
- **Cross-remote communication:** Use custom events or a shared event bus provided by the shell. Never share state directly between remotes.

### Accessibility

All React SPA accessibility requirements apply. Additionally:
- Ensure focus management works correctly when navigating between remote-loaded sections.
- Remote components must not break the shell's accessibility tree.
- Test keyboard navigation across remote boundaries.
