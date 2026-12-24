namespace PostOffice.Api.Middleware;

public sealed class LoggingExceptionsMiddleware
{
    private readonly RequestDelegate _next;
    private readonly ILogger<LoggingExceptionsMiddleware> _logger;

    public LoggingExceptionsMiddleware(
        RequestDelegate next,
        ILogger<LoggingExceptionsMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await _next(context);
        }
        catch (Exception exception)
        {
            _logger.LogError(
                exception,
                "Unhandled exception for {Method} {Path}",
                context.Request.Method,
                context.Request.Path);

            if (context.Response.HasStarted)
            {
                throw;
            }

            context.Response.StatusCode = StatusCodes.Status500InternalServerError;
            await context.Response.WriteAsJsonAsync(new
            {
                error = "An unexpected error occurred."
            });
        }
    }
}
