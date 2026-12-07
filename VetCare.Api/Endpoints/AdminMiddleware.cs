namespace VetCare.Api.Endpoints;

public static class AdminMiddlewareExtensions
{
    public static IApplicationBuilder UseAdminGuard(this IApplicationBuilder app)
    {
        return app.Use(async (context, next) =>
        {
            var path = context.Request.Path;
            var isApiAdmin = path.StartsWithSegments("/api/admin");
            var isAdminArea = isApiAdmin || path.StartsWithSegments("/admin");

            if (isAdminArea)
            {
                context.Response.OnStarting(() =>
                {
                    context.Response.Headers["X-Robots-Tag"] = "noindex, nofollow";
                    if (isApiAdmin)
                    {
                        context.Response.Headers["Cache-Control"] = "no-store";
                    }

                    return Task.CompletedTask;
                });
            }

            if (isApiAdmin && IsMutatingMethod(context.Request.Method)
                && context.Request.Headers["X-Requested-With"] != "XMLHttpRequest")
            {
                context.Response.StatusCode = StatusCodes.Status400BadRequest;
                await context.Response.WriteAsJsonAsync(new { error = "Nevažeći zahtjev." });
                return;
            }

            await next();
        });
    }

    private static bool IsMutatingMethod(string method) =>
        HttpMethods.IsPost(method) || HttpMethods.IsPut(method) || HttpMethods.IsPatch(method) || HttpMethods.IsDelete(method);
}
