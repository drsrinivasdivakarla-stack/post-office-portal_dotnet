# Frontend

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.3.2.

## Component layout

Application components are grouped under `src/app/components/`. Each component's TypeScript and template files are kept together in its own folder, for example `src/app/components/dashboard/dashboard.ts` and `src/app/components/dashboard/dashboard.html`.

## Technical flow

```text
main.ts
  -> app.config.ts
  -> app.routes.ts
  -> component
  -> ApiService/AuthService/shared state
  -> HttpClient
  -> auth/loading interceptors
  -> ASP.NET Core /api/*
```

`app.routes.ts` uses `authGuard` and `adminGuard`. `authInterceptor` attaches the session Bearer token and clears invalid sessions on 401. `loadingInterceptor` counts active HTTP requests.

## Functional flow

- Login: [components/login/](/Users/drsrini/Desktop/Python_Projects/post-office-portal_dotnet/frontend/src/app/components/login) submits credentials through `AuthService`.
- Dashboard: [components/dashboard/](/Users/drsrini/Desktop/Python_Projects/post-office-portal_dotnet/frontend/src/app/components/dashboard) requests scoped statistics.
- Shipments: [components/shipments/](/Users/drsrini/Desktop/Python_Projects/post-office-portal_dotnet/frontend/src/app/components/shipments) lists, creates, updates, and removes shipments.
- Post offices: [components/offices/](/Users/drsrini/Desktop/Python_Projects/post-office-portal_dotnet/frontend/src/app/components/offices) manages post-office records.
- Master data: [components/master-page/](/Users/drsrini/Desktop/Python_Projects/post-office-portal_dotnet/frontend/src/app/components/master-page), [components/master-list/](/Users/drsrini/Desktop/Python_Projects/post-office-portal_dotnet/frontend/src/app/components/master-list), and [components/countries/](/Users/drsrini/Desktop/Python_Projects/post-office-portal_dotnet/frontend/src/app/components/countries) manage configuration.
- Documentation: [components/docs/](/Users/drsrini/Desktop/Python_Projects/post-office-portal_dotnet/frontend/src/app/components/docs) renders and downloads the application guide.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
