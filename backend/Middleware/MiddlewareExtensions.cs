namespace PostOffice.Api.Middleware;

public static class MiddlewareExtensions
{
    public static IApplicationBuilder UseLoggingExceptions(this IApplicationBuilder app) =>
        app.UseMiddleware<LoggingExceptionsMiddleware>();

    // Exception handling is registered explicitly in Program.cs to keep request
    // pipeline events visible and ordered.
    public static IApplicationBuilder UseApiExceptionHandling(this IApplicationBuilder app) =>
        app.UseMiddleware<ApiExceptionHandlingMiddleware>();
}
