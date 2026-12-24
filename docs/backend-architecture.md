# Current Technical Architecture

## Runtime components

| Component | Responsibility |
|---|---|
| Angular SPA (`frontend/`) | Pages, route guards, HTTP services/interceptors, and shared state |
| ASP.NET Core API (`backend/`) | HTTP endpoints and API composition |
| Controllers | Route requests to store operations and shape HTTP responses |
| `PostOfficeStore` | Current in-memory CRUD offices, shipments, master data, seed data, and business rules |
| PostgreSQL/Npgsql | Connection and `PO_SAMPLE` schema validation; `/api/health` executes a database query |
| Middleware | CORS, unhandled-exception logging, and expected API exception responses |

## Technical request flow

```text
Browser / Angular
  1. Angular route guard/interceptor
  2. HTTP request to /api/*
       |
       v
ASP.NET Core Kestrel
  3. CORS middleware
  4. LoggingExceptionsMiddleware
  5. ApiExceptionHandlingMiddleware
  6. Controller action
  7. PostOfficeStore
  8. Response/exception back through the pipeline
       |
       v
Angular HttpClient
  9. Auth/loading interceptors process the response
```

## Source layout

```text
backend/
  Program.cs                    Service registration and pipeline order
  Controllers.cs                API controllers
  Models.cs                     API/domain DTO-style models
  PostOfficeStore.cs            In-memory state and business operations
  Middleware/
    LoggingExceptionsMiddleware.cs
    ApiExceptionHandlingMiddleware.cs
    MiddlewareExtensions.cs

frontend/src/app/
  api.service.ts
  auth.ts
  loading.ts
  app.routes.ts
  components/
    app/
    dashboard/
    login/
    offices/
    shipments/
    master-page/
    master-list/
    countries/
    docs/
```

## Pipeline and middleware order

`Program.cs` registers CORS, logging, expected-exception handling, and controllers.

1. CORS allows Angular origins and headers.
2. `LoggingExceptionsMiddleware` catches exceptions not handled downstream and logs them with `ILogger`.
3. `ApiExceptionHandlingMiddleware` converts `ApiException` to the configured status and `{ "error": "..." }`.
4. Controllers execute and call `PostOfficeStore`.

Store operations use centralized try/catch execution helpers:

- `ApiException` is rethrown for the expected API exception middleware.
- Other exceptions are logged with operation context and rethrown for logging middleware.

## Controller flow

- `AuthController`: login/logout and demo session-token tracking.
- `CountriesController`: built-in/runtime country operations.
- `MasterController`: master-data read/update operations.
- `StatsController`: dashboard aggregates.
- `PostOfficesController`: post-office CRUD.
- `ShipmentsController`: shipment filtering, paging, CRUD.

## Functional flows

### Sign in

1. Login component validates/submits credentials.
2. Angular `AuthService` calls `POST /api/auth/login`.
3. API validates the demo credentials and returns token, username, and role.
4. Angular stores session state and activates guards/interceptors.

### Protected page

1. `authGuard` checks Angular session state.
2. `authInterceptor` adds `Authorization: Bearer <token>`.
3. CORS middleware permits the browser request.
4. Controller handles the route.
5. Loading interceptor updates the shared loading state.

### Shipment create

1. Shipments component creates a request payload.
2. Angular calls `POST /api/shipments`.
3. `ShipmentsController` passes JSON to `PostOfficeStore.AddShipment`.
4. Store validates master type/status, weight, offices, and shipment-number rules.
5. Store adds the shipment and returns it.
6. Controller returns HTTP 201.

Validation failures throw `ApiException` and produce a status/error JSON response.

### Shipment list

1. Angular sends status/type/weight/location/country/shipment-number filters plus page/page size.
2. `ShipmentsController` calls `PostOfficeStore.AllShipments`.
3. Store filters and sorts newest first.
4. Controller slices the result and returns `items`, `total`, `page`, and `pageSize`.

### Post-office CRUD

1. Angular calls post-office endpoints.
2. `PostOfficesController` delegates to `PostOfficeStore`.
3. Store validates required fields, duplicate ZIP/name, immutable country/ZIP updates, and shipment usage.
4. Controller returns JSON or 204.

### Dashboard

1. Angular requests `/api/stats`, optionally including country scope.
2. `StatsController` scopes offices and shipments.
3. It calculates totals and status/type/weight/location/route aggregates.
4. Recent shipments and average weight are included in the response.

## Storage state

The C# API connects to PostgreSQL and validates the `PO_SAMPLE` schema at startup. `/api/health` executes a PostgreSQL query. The current CRUD `PostOfficeStore` is still in-memory and resets on API restart; it is not yet a PostgreSQL-backed repository.
