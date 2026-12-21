namespace VetCare.Api.Services;

public static class ClientIp
{
    public static string Get(HttpContext httpContext) =>
        httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
}
