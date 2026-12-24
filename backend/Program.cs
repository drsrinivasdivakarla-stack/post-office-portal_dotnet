using PostOffice.Api.Middleware;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);

// 1. Register application services.
builder.Services.AddControllers();
builder.Services.AddSingleton<PostOfficeStore>();
var postgresConnectionString = builder.Configuration.GetConnectionString("Postgres")
    ?? throw new InvalidOperationException("ConnectionStrings:Postgres is required.");
var postgresPassword = builder.Configuration["POSTGRES_PASSWORD"];
if (!string.IsNullOrWhiteSpace(postgresPassword))
{
    postgresConnectionString = $"{postgresConnectionString};Password={postgresPassword}";
}
builder.Services.AddSingleton(_ => NpgsqlDataSource.Create(postgresConnectionString));

// 2. Register CORS configuration.
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy => policy
        .AllowAnyOrigin()
        .AllowAnyHeader()
        .AllowAnyMethod());
});

var app = builder.Build();

// 3. Request pipeline - CORS (placed before exception handling so CORS headers
// are also added to error responses).
app.UseCors();

// 4. Request pipeline - log unhandled exceptions.
app.UseLoggingExceptions();

// 5. Request pipeline - convert expected API exceptions to HTTP responses.
app.UseApiExceptionHandling();

// 6. Endpoint execution.
app.MapControllers();

app.Run();
