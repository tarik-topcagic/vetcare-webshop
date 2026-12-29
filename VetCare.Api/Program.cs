using System.Text.RegularExpressions;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.ResponseCompression;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.Net.Http.Headers;
using SixLabors.ImageSharp;
using SixLabors.ImageSharp.Memory;
using VetCare.Api.Data;
using VetCare.Api.Endpoints;
using VetCare.Api.Services;

static bool HasContentHash(string fileName) =>
    Regex.IsMatch(fileName, @"-[0-9a-zA-Z]{8,}\.[^.]+$");

Configuration.Default.MemoryAllocator = MemoryAllocator.Create(new MemoryAllocatorOptions
{
    AllocationLimitMegabytes = 512,
});

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.
// Learn more about configuring Swagger/OpenAPI at https://aka.ms/aspnetcore/swashbuckle
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

builder.Services.AddResponseCompression(options =>
{
    options.EnableForHttps = true;
});

builder.Services.AddDbContext<VetCareDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("DefaultConnection")));

builder.Services.AddScoped<ISalePricingService, SalePricingService>();

builder.Services.Configure<EmailSettings>(builder.Configuration.GetSection(EmailSettings.SectionName));
builder.Services.AddSingleton<IEmailSender, SmtpEmailSender>();
builder.Services.Configure<ShopSettings>(builder.Configuration.GetSection(ShopSettings.SectionName));
builder.Services.AddSingleton<IOrderNotifier, OrderNotifier>();
builder.Services.AddSingleton<OrderEmailResendGate>();
builder.Services.AddSingleton<EmailQueue>();
builder.Services.AddHostedService<EmailDispatchService>();

if (builder.Configuration.GetValue<bool>("ReverseProxy:TrustForwardedHeaders"))
{
    builder.Services.Configure<ForwardedHeadersOptions>(options =>
    {
        options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
        options.KnownNetworks.Clear();
        options.KnownProxies.Clear();
    });
}

builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
    .AddCookie(CookieAuthenticationDefaults.AuthenticationScheme, options =>
    {
        options.Cookie.Name = "vcsession";
        options.Cookie.HttpOnly = true;
        options.Cookie.SameSite = Microsoft.AspNetCore.Http.SameSiteMode.Strict;
        options.Cookie.SecurePolicy = builder.Environment.IsDevelopment()
            ? CookieSecurePolicy.SameAsRequest
            : CookieSecurePolicy.Always;
        options.ExpireTimeSpan = TimeSpan.FromHours(12);
        options.SlidingExpiration = true;
        options.Events.OnRedirectToLogin = context =>
        {
            context.Response.StatusCode = StatusCodes.Status401Unauthorized;
            return Task.CompletedTask;
        };
        options.Events.OnRedirectToAccessDenied = context =>
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            return Task.CompletedTask;
        };
    });

builder.Services.AddAuthorization();

builder.Services.AddRateLimiter(options =>
{
    options.AddPolicy("admin-login", httpContext =>
    {
        var ip = ClientIp.Get(httpContext);
        return RateLimitPartition.GetFixedWindowLimiter(ip, _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 5,
            Window = TimeSpan.FromMinutes(10),
            QueueLimit = 0,
        });
    });

    static bool IsContactSubmit(HttpContext httpContext) =>
        HttpMethods.IsPost(httpContext.Request.Method)
        && httpContext.Request.Path.Equals(ContactEndpoints.Path, StringComparison.OrdinalIgnoreCase);

    static bool IsOrderSubmit(HttpContext httpContext) =>
        HttpMethods.IsPost(httpContext.Request.Method)
        && httpContext.Request.Path.Equals(OrderEndpoints.Path, StringComparison.OrdinalIgnoreCase);

    static PartitionedRateLimiter<HttpContext> SubmitLimiter(Func<HttpContext, bool> applies, string name, int permitLimit, TimeSpan window) =>
        PartitionedRateLimiter.Create<HttpContext, string>(httpContext =>
            applies(httpContext)
                ? RateLimitPartition.GetFixedWindowLimiter($"{name}:{ClientIp.Get(httpContext)}", _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = permitLimit,
                    Window = window,
                    QueueLimit = 0,
                })
                : RateLimitPartition.GetNoLimiter(string.Empty));

    options.GlobalLimiter = PartitionedRateLimiter.CreateChained(
        SubmitLimiter(IsContactSubmit, "contact-short", 3, TimeSpan.FromMinutes(15)),
        SubmitLimiter(IsContactSubmit, "contact-daily", 15, TimeSpan.FromDays(1)),
        SubmitLimiter(IsOrderSubmit, "order-short", 5, TimeSpan.FromMinutes(15)),
        SubmitLimiter(IsOrderSubmit, "order-daily", 20, TimeSpan.FromDays(1)));

    options.OnRejected = async (context, token) =>
    {
        context.HttpContext.Response.StatusCode = StatusCodes.Status429TooManyRequests;
        var retryAfterSeconds = 600;
        if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter))
        {
            retryAfterSeconds = (int)retryAfter.TotalSeconds;
        }

        context.HttpContext.Response.Headers.RetryAfter = retryAfterSeconds.ToString();
        var minutes = Math.Max(1, (int)Math.Ceiling(retryAfterSeconds / 60.0));

        if (IsContactSubmit(context.HttpContext))
        {
            await context.HttpContext.Response.WriteAsJsonAsync(
                new { error = "Poslali ste previše poruka u kratkom vremenu. Pokušajte ponovo kasnije ili nas nazovite telefonom." }, token);
            return;
        }

        if (IsOrderSubmit(context.HttpContext))
        {
            await context.HttpContext.Response.WriteAsJsonAsync(
                new { error = "Poslali ste previše narudžbi u kratkom vremenu. Pokušajte ponovo kasnije ili nas nazovite telefonom." }, token);
            return;
        }

        await context.HttpContext.Response.WriteAsJsonAsync(
            new { error = $"Previše pokušaja, pokušaj ponovo za {minutes} minuta." }, token);
    };
});

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<VetCareDbContext>();
    await DbSeeder.SeedCategoriesAsync(db);
}

if (app.Configuration.GetValue<bool>("ReverseProxy:TrustForwardedHeaders"))
{
    app.UseForwardedHeaders();
}

app.UseAdminGuard();

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseResponseCompression();

app.UseHttpsRedirection();

app.UseDefaultFiles();
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        var headers = ctx.Context.Response.GetTypedHeaders();
        headers.CacheControl = app.Environment.IsDevelopment() || !HasContentHash(ctx.File.Name)
            ? new CacheControlHeaderValue { NoCache = true }
            : new CacheControlHeaderValue { Public = true, MaxAge = TimeSpan.FromDays(365), Extensions = { new NameValueHeaderValue("immutable") } };
    },
});

var productImagesPath = Path.GetFullPath(Path.Combine(
    app.Environment.ContentRootPath,
    builder.Configuration["ProductImages:Path"] ?? "product-images"));
Directory.CreateDirectory(productImagesPath);
app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new PhysicalFileProvider(productImagesPath),
    RequestPath = "/product-images",
    OnPrepareResponse = ctx =>
    {
        var headers = ctx.Context.Response.GetTypedHeaders();
        headers.CacheControl = new CacheControlHeaderValue
        {
            Public = true,
            MaxAge = TimeSpan.FromDays(365),
            Extensions = { new NameValueHeaderValue("immutable") },
        };
    },
});

var summaries = new[]
{
    "Freezing", "Bracing", "Chilly", "Cool", "Mild", "Warm", "Balmy", "Hot", "Sweltering", "Scorching"
};

app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapProductEndpoints();
app.MapAdminEndpoints();
app.MapAdminProductEndpoints();
app.MapAdminProductFormEndpoints();
app.MapAdminMessageEndpoints();
app.MapAdminNotificationEndpoints();
app.MapAdminOrderEndpoints();
app.MapContactEndpoints();
app.MapOrderEndpoints();

app.MapGet("/api/weatherforecast", () =>
{
    var forecast =  Enumerable.Range(1, 5).Select(index =>
        new WeatherForecast
        (
            DateOnly.FromDateTime(DateTime.Now.AddDays(index)),
            Random.Shared.Next(-20, 55),
            summaries[Random.Shared.Next(summaries.Length)]
        ))
        .ToArray();
    return forecast;
})
.WithName("GetWeatherForecast")
.WithOpenApi();

app.MapFallback(async context =>
{
    if (context.Request.Path.StartsWithSegments("/api"))
    {
        context.Response.StatusCode = StatusCodes.Status404NotFound;
        return;
    }

    context.Response.ContentType = "text/html";
    await context.Response.SendFileAsync(
        Path.Combine(app.Environment.WebRootPath, "index.html"));
});

app.Run();

record WeatherForecast(DateOnly Date, int TemperatureC, string? Summary)
{
    public int TemperatureF => 32 + (int)(TemperatureC / 0.5556);
}
