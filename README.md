# Post Office Portal

Post Office Portal is an Angular TypeScript single-page application backed by a C#/.NET 10 ASP.NET Core API.

## Architecture

```text
Angular SPA
  -> ApiService HTTP calls
  -> ASP.NET Core controllers
  -> PostOfficeStore (current in-memory CRUD store)

Backend also has an active PostgreSQL/Npgsql connection:
  -> PO_SAMPLE schema validation at startup
  -> /api/health verifies SELECT 1

Program.cs request pipeline:
CORS -> LoggingExceptionsMiddleware -> ApiExceptionHandlingMiddleware -> controllers
```

The active frontend is in [frontend/](/Users/drsrini/Desktop/Python_Projects/post-office-portal_dotnet/frontend). The active C# backend is in [backend/](/Users/drsrini/Desktop/Python_Projects/post-office-portal_dotnet/backend). [backend-node-legacy/](/Users/drsrini/Desktop/Python_Projects/post-office-portal_dotnet/backend-node-legacy) is retained for reference only.

## Run

Start the API:

```bash
cd backend
export POSTGRES_PASSWORD='your-postgres-password'
dotnet run --launch-profile http
# npm run dev is also available
```

Start Angular in another terminal:

```bash
cd frontend
npm install
npm start
```

- API: `http://localhost:3000/api`
- Angular: `http://localhost:4200`

## Functional flows

- Authentication: Angular submits credentials to `/api/auth/login`; the API returns a demo token and role, Angular stores session state, and HTTP requests receive the Bearer token.
- Post-office management: Angular CRUD calls reach `PostOfficesController`, which delegates to `PostOfficeStore`.
- Shipment management: Angular sends filters/paging to `ShipmentsController`; `PostOfficeStore` filters, sorts, and pages shipments.
- Dashboard: Angular requests `/api/stats`; the API aggregates shipment and office data.
- Master data/countries: Angular calls their controllers and stores the active in-memory configuration.
- PostgreSQL: The C# API validates a Npgsql connection and the `PO_SAMPLE` tables at startup.
- Cross-cutting exceptions: expected `ApiException` cases become HTTP responses; unexpected exceptions are logged and become generic HTTP 500 responses.

## PostgreSQL

The active C# backend uses `ConnectionStrings:Postgres` from `backend/appsettings.json` and connects to local PostgreSQL database `postgres`, schema `PO_SAMPLE`. Startup requires these seven tables:

`countries`, `shipment_types`, `shipment_statuses`, `weight_bands`, `post_offices`, `shipments`, `shipment_counters`.

The connection health endpoint is `GET /api/health`.

The existing in-memory `PostOfficeStore` is still the application's CRUD data store; PostgreSQL is currently connected and validated, but CRUD records are not yet being read/written by `PostOfficeStore`.

## Demo logins

- `admin` / `admin@123`
- `user` / `user@123`

## Build and test

```bash
cd backend
dotnet build

cd ../frontend
npm run build
npm test -- --watch=false
```

See [docs/backend-architecture.md](/Users/drsrini/Desktop/Python_Projects/post-office-portal_dotnet/docs/backend-architecture.md) for the technical flow and [frontend/README.md](/Users/drsrini/Desktop/Python_Projects/post-office-portal_dotnet/frontend/README.md) for frontend layout.
