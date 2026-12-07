using System.Security.Claims;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.EntityFrameworkCore;
using VetCare.Api.Data;
using VetCare.Api.Dtos;
using VetCare.Api.Services;

namespace VetCare.Api.Endpoints;

public static class AdminEndpoints
{
    public static void MapAdminEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost("/api/admin/login", Login).RequireRateLimiting("admin-login");

        var group = app.MapGroup("/api/admin").RequireAuthorization();
        group.MapGet("/me", Me);
        group.MapPost("/logout", Logout);
        group.MapGet("/dashboard", GetDashboard);
    }

    private static async Task<IResult> Login(LoginRequest request, HttpContext http, IConfiguration config)
    {
        var storedHash = config["Admin:PasswordHash"];
        if (string.IsNullOrWhiteSpace(storedHash))
        {
            return Results.Json(
                new { error = "Administratorska lozinka nije podešena na serveru." },
                statusCode: StatusCodes.Status503ServiceUnavailable);
        }

        if (string.IsNullOrEmpty(request.Password) || !AdminPasswordHasher.Verify(request.Password, storedHash))
        {
            await Task.Delay(500);
            return Results.Json(new { error = "Pogrešna lozinka." }, statusCode: StatusCodes.Status401Unauthorized);
        }

        var identity = new ClaimsIdentity(
            [new Claim(ClaimTypes.Name, "admin")],
            CookieAuthenticationDefaults.AuthenticationScheme);

        await http.SignInAsync(
            CookieAuthenticationDefaults.AuthenticationScheme,
            new ClaimsPrincipal(identity),
            new AuthenticationProperties { IsPersistent = false });

        return Results.Ok();
    }

    private static IResult Me() => Results.Ok();

    private static async Task<IResult> Logout(HttpContext http)
    {
        await http.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
        return Results.Ok();
    }

    private static async Task<IResult> GetDashboard(VetCareDbContext db, ISalePricingService pricing)
    {
        var now = DateTime.UtcNow;

        var rows = await db.Products
            .AsNoTracking()
            .Where(p => p.IsActive)
            .Select(p => new
            {
                p.Id,
                p.Name,
                p.Slug,
                p.Price,
                p.OldPrice,
                p.SaleStartDate,
                p.SaleEndDate,
                p.PriceOnRequest,
                p.StockStatus,
                p.Description,
                HasCategory = p.ProductCategories.Any(),
                HasImage = p.Images.Any(),
            })
            .ToListAsync();

        var onSale = rows.Count(r => pricing.IsSaleActive(r.Price, r.OldPrice, r.SaleStartDate, r.SaleEndDate, now));
        var unavailable = rows.Count(r => r.StockStatus == Models.StockStatus.Nedostupno);
        var priceOnRequest = rows.Count(r => r.PriceOnRequest);

        var withProblems = rows
            .Select(r => new
            {
                r.Id,
                r.Name,
                r.Slug,
                Problems = BuildProblems(r.HasCategory, r.HasImage, r.Price, r.PriceOnRequest, r.Description),
            })
            .Where(r => r.Problems.Count > 0)
            .OrderByDescending(r => r.Problems.Count)
            .ThenBy(r => r.Name, StringComparer.Ordinal)
            .ToList();

        var attention = withProblems
            .Take(10)
            .Select(r => new AdminAttentionItemDto(r.Id, r.Name, r.Slug, r.Problems))
            .ToList();

        var counts = new AdminDashboardCountsDto(rows.Count, onSale, unavailable, priceOnRequest, withProblems.Count);

        var recentRows = await db.Products
            .AsNoTracking()
            .Where(p => p.IsActive)
            .OrderByDescending(p => p.UpdatedAt)
            .Take(4)
            .Select(p => new
            {
                p.Id,
                p.Name,
                p.Slug,
                p.Price,
                p.PriceOnRequest,
                p.StockStatus,
                MainImageUrl = p.Images.Where(i => i.SortOrder == 0).Select(i => "/product-images/" + i.FileName).FirstOrDefault(),
            })
            .ToListAsync();

        var recent = recentRows
            .Select(r => new AdminRecentProductDto(
                r.Id,
                r.Name,
                r.Slug,
                pricing.GetCurrentPrice(r.Price, r.PriceOnRequest),
                r.PriceOnRequest,
                r.StockStatus,
                r.MainImageUrl))
            .ToList();

        return Results.Ok(new AdminDashboardDto(counts, attention, recent));
    }

    private static List<string> BuildProblems(bool hasCategory, bool hasImage, decimal? price, bool priceOnRequest, string description)
    {
        var problems = new List<string>();
        if (!hasCategory) problems.Add("Bez kategorije");
        if (!hasImage) problems.Add("Bez slike");
        if (price is null && !priceOnRequest) problems.Add("Bez cijene");
        if (description.Trim().Length < 50) problems.Add("Bez opisa");
        return problems;
    }
}
