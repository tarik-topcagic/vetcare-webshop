using Microsoft.EntityFrameworkCore;
using VetCare.Api.Data;
using VetCare.Api.Dtos;
using VetCare.Api.Services;

namespace VetCare.Api.Endpoints;

public static class AdminProductsEndpoints
{
    private const int DefaultPageSize = 20;
    private const int MaxPageSize = 100;

    private static readonly string[] StatusKeys =
    [
        "active", "hidden", "onSale", "unavailable", "limited",
        "priceOnRequest", "featured", "noImage", "noCategory", "attention",
    ];

    private static string FoldDiacritics(string value) => value
        .ToLowerInvariant()
        .Replace("č", "c").Replace("ć", "c")
        .Replace("š", "s")
        .Replace("ž", "z")
        .Replace("đ", "d");

    private sealed record AdminProductRow(
        int Id,
        string Name,
        string? Brand,
        decimal? Price,
        decimal? SalePrice,
        DateTime? SaleStartDate,
        DateTime? SaleEndDate,
        bool PriceOnRequest,
        string StockStatus,
        bool IsActive,
        bool IsFeatured,
        string Description,
        DateTime CreatedAt,
        DateTime UpdatedAt,
        string? ThumbnailUrl,
        List<string> Categories,
        bool HasCategory,
        bool HasImage,
        bool RequiresPrescription);

    public static void MapAdminProductEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/admin").RequireAuthorization();
        group.MapGet("/products", GetProducts);
        group.MapGet("/categories", GetCategories);
        group.MapPatch("/products/{id:int}/quick", QuickUpdate);
    }

    private static bool MatchesStatus(
        string status,
        bool isActive,
        bool onSaleAdmin,
        string stockStatus,
        bool priceOnRequest,
        bool isFeatured,
        bool hasImage,
        bool hasCategory,
        int problemCount) => status switch
    {
        "active" => isActive,
        "hidden" => !isActive,
        "onSale" => isActive && onSaleAdmin,
        "unavailable" => isActive && stockStatus == Models.StockStatus.Nedostupno,
        "limited" => stockStatus == Models.StockStatus.OgraniceneZalihe,
        "priceOnRequest" => isActive && priceOnRequest,
        "featured" => isFeatured,
        "noImage" => !hasImage,
        "noCategory" => !hasCategory,
        "attention" => isActive && problemCount > 0,
        _ => true,
    };

    private static async Task<IResult> GetProducts(
        VetCareDbContext db,
        ISalePricingService pricing,
        string? q,
        string? category,
        string? status,
        string? sort,
        int page = 1,
        int pageSize = DefaultPageSize)
    {
        page = page < 1 ? 1 : page;
        pageSize = pageSize < 1 ? DefaultPageSize : Math.Min(pageSize, MaxPageSize);

        var now = DateTime.UtcNow;
        var query = db.Products.AsNoTracking().AsQueryable();

        var normalizedCategory = category?.Trim().ToLowerInvariant();
        if (!string.IsNullOrEmpty(normalizedCategory))
        {
            query = query.Where(p => p.ProductCategories.Any(pc => pc.Category.Slug == normalizedCategory));
        }

        if (!string.IsNullOrWhiteSpace(q))
        {
            var foldedQuery = FoldDiacritics(q);
            query = query.Where(p =>
                EF.Functions.ILike(p.Name, $"%{q}%")
                || (p.Brand != null && EF.Functions.ILike(p.Brand, $"%{q}%"))
                || (p.VariantGroup != null && EF.Functions.ILike(p.VariantGroup, $"%{q}%"))
                || p.Name.ToLower().Replace("č", "c").Replace("ć", "c").Replace("š", "s").Replace("ž", "z").Replace("đ", "d").Contains(foldedQuery)
                || (p.Brand != null && p.Brand.ToLower().Replace("č", "c").Replace("ć", "c").Replace("š", "s").Replace("ž", "z").Replace("đ", "d").Contains(foldedQuery))
                || (p.VariantGroup != null && p.VariantGroup.ToLower().Replace("č", "c").Replace("ć", "c").Replace("š", "s").Replace("ž", "z").Replace("đ", "d").Contains(foldedQuery)));
        }

        var rows = await query
            .Select(p => new AdminProductRow(
                p.Id,
                p.Name,
                p.Brand,
                p.Price,
                p.SalePrice,
                p.SaleStartDate,
                p.SaleEndDate,
                p.PriceOnRequest,
                p.StockStatus,
                p.IsActive,
                p.IsFeatured,
                p.Description,
                p.CreatedAt,
                p.UpdatedAt,
                p.Images.Where(i => i.SortOrder == 0).Select(i => "/product-images/" + i.FileName).FirstOrDefault(),
                p.ProductCategories.Select(pc => pc.Category.Name).ToList(),
                p.ProductCategories.Any(),
                p.Images.Any(),
                p.RequiresPrescription))
            .ToListAsync();

        var computed = rows.Select(r =>
        {
            var state = pricing.GetSaleState(r.Price, r.PriceOnRequest, r.SalePrice, r.SaleStartDate, r.SaleEndDate, now);
            var onSaleAdmin = pricing.IsOnSaleAdmin(r.Price, r.SalePrice, r.SaleEndDate, now);
            var problems = AdminProductProblems.Build(r.HasCategory, r.HasImage, r.Price, r.PriceOnRequest, r.Description);
            if (r.SalePrice is not null && r.SaleEndDate is not null && r.SaleEndDate < now)
            {
                problems.Add("Akcija istekla");
            }

            return new { Row = r, State = state, OnSaleAdmin = onSaleAdmin, Problems = problems };
        }).ToList();

        var statusCounts = new Dictionary<string, int> { ["all"] = computed.Count };
        foreach (var key in StatusKeys)
        {
            statusCounts[key] = computed.Count(c => MatchesStatus(
                key, c.Row.IsActive, c.OnSaleAdmin, c.Row.StockStatus, c.Row.PriceOnRequest,
                c.Row.IsFeatured, c.Row.HasImage, c.Row.HasCategory, c.Problems.Count));
        }

        var normalizedStatus = status?.Trim();
        var filtered = string.IsNullOrEmpty(normalizedStatus) || normalizedStatus == "all"
            ? computed
            : computed.Where(c => MatchesStatus(
                normalizedStatus, c.Row.IsActive, c.OnSaleAdmin, c.Row.StockStatus, c.Row.PriceOnRequest,
                c.Row.IsFeatured, c.Row.HasImage, c.Row.HasCategory, c.Problems.Count)).ToList();

        var totalCount = filtered.Count;

        filtered = (sort?.Trim()) switch
        {
            "name-desc" => filtered.OrderByDescending(c => c.Row.Name, StringComparer.Ordinal).ToList(),
            "price-asc" => filtered.OrderBy(c => pricing.GetEffectivePrice(c.Row.Price, c.Row.PriceOnRequest, c.Row.SalePrice, c.Row.SaleStartDate, c.Row.SaleEndDate, now) ?? decimal.MaxValue).ToList(),
            "price-desc" => filtered.OrderByDescending(c => pricing.GetEffectivePrice(c.Row.Price, c.Row.PriceOnRequest, c.Row.SalePrice, c.Row.SaleStartDate, c.Row.SaleEndDate, now) ?? decimal.MinValue).ToList(),
            "newest" => filtered.OrderByDescending(c => c.Row.CreatedAt).ToList(),
            "updated" => filtered.OrderByDescending(c => c.Row.UpdatedAt).ToList(),
            _ => normalizedStatus == "onSale"
                ? filtered.OrderBy(c => c.State == SaleState.Upcoming ? 1 : 0).ThenBy(c => c.Row.Name, StringComparer.Ordinal).ToList()
                : filtered.OrderBy(c => c.Row.Name, StringComparer.Ordinal).ToList(),
        };

        var pageItems = filtered
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(c => ToDto(c.Row, c.State, c.Problems, pricing, now))
            .ToList();

        var totalPages = totalCount == 0 ? 0 : (int)Math.Ceiling(totalCount / (double)pageSize);

        return Results.Ok(new AdminProductsResultDto(pageItems, totalCount, page, pageSize, totalPages, statusCounts));
    }

    private static AdminProductListItemDto ToDto(AdminProductRow r, SaleState state, List<string> problems, ISalePricingService pricing, DateTime now)
    {
        var discountPercent = state == SaleState.None ? null : pricing.GetDiscountPercent(r.Price, r.SalePrice);

        return new(
            r.Id,
            r.Name,
            r.Brand,
            r.ThumbnailUrl,
            r.Price,
            pricing.GetEffectivePrice(r.Price, r.PriceOnRequest, r.SalePrice, r.SaleStartDate, r.SaleEndDate, now),
            r.SalePrice,
            state.ToString().ToLowerInvariant(),
            discountPercent,
            state == SaleState.Active ? SaleDateHelper.ToLocalDateString(r.SaleEndDate) : null,
            state == SaleState.Upcoming ? SaleDateHelper.ToLocalDateString(r.SaleStartDate) : null,
            state == SaleState.Upcoming ? SaleDateHelper.DaysUntil(r.SaleStartDate, now) : null,
            r.PriceOnRequest,
            r.StockStatus,
            r.IsActive,
            r.IsFeatured,
            r.Categories,
            problems,
            r.RequiresPrescription);
    }

    private static async Task<IResult> GetCategories(VetCareDbContext db)
    {
        var categories = await db.Categories
            .AsNoTracking()
            .OrderBy(c => c.DisplayOrder)
            .Select(c => new AdminCategoryDto(c.Id, c.Name, c.Slug, c.ProductCategories.Count()))
            .ToListAsync();

        return Results.Ok(categories);
    }

    private static async Task<IResult> QuickUpdate(
        int id,
        AdminQuickUpdateRequest request,
        VetCareDbContext db,
        ISalePricingService pricing)
    {
        if (request.StockStatus is not null && !Models.StockStatus.All.Contains(request.StockStatus))
        {
            return Results.BadRequest(new { error = "Nevažeći status zalihe." });
        }

        var product = await db.Products.FirstOrDefaultAsync(p => p.Id == id);
        if (product is null)
        {
            return Results.NotFound();
        }

        if (request.IsActive is not null) product.IsActive = request.IsActive.Value;
        if (request.IsFeatured is not null) product.IsFeatured = request.IsFeatured.Value;
        if (request.StockStatus is not null) product.StockStatus = request.StockStatus;
        product.UpdatedAt = DateTime.UtcNow;

        await db.SaveChangesAsync();

        var row = await db.Products
            .AsNoTracking()
            .Where(p => p.Id == id)
            .Select(p => new AdminProductRow(
                p.Id,
                p.Name,
                p.Brand,
                p.Price,
                p.SalePrice,
                p.SaleStartDate,
                p.SaleEndDate,
                p.PriceOnRequest,
                p.StockStatus,
                p.IsActive,
                p.IsFeatured,
                p.Description,
                p.CreatedAt,
                p.UpdatedAt,
                p.Images.Where(i => i.SortOrder == 0).Select(i => "/product-images/" + i.FileName).FirstOrDefault(),
                p.ProductCategories.Select(pc => pc.Category.Name).ToList(),
                p.ProductCategories.Any(),
                p.Images.Any(),
                p.RequiresPrescription))
            .FirstAsync();

        var now = DateTime.UtcNow;
        var state = pricing.GetSaleState(row.Price, row.PriceOnRequest, row.SalePrice, row.SaleStartDate, row.SaleEndDate, now);
        var problems = AdminProductProblems.Build(row.HasCategory, row.HasImage, row.Price, row.PriceOnRequest, row.Description);
        if (row.SalePrice is not null && row.SaleEndDate is not null && row.SaleEndDate < now)
        {
            problems.Add("Akcija istekla");
        }

        return Results.Ok(ToDto(row, state, problems, pricing, now));
    }
}
