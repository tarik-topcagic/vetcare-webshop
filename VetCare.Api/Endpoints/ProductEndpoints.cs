using Microsoft.EntityFrameworkCore;
using VetCare.Api.Data;
using VetCare.Api.Dtos;
using VetCare.Api.Services;

namespace VetCare.Api.Endpoints;

public static class ProductEndpoints
{
    private const int DefaultPageSize = 24;
    private const int MaxPageSize = 60;

    private static string FoldDiacritics(string value) => value
        .ToLowerInvariant()
        .Replace("č", "c").Replace("ć", "c")
        .Replace("š", "s")
        .Replace("ž", "z")
        .Replace("đ", "d");

    private sealed record ProductCardRow(
        int Id,
        string Name,
        string Slug,
        decimal? Price,
        bool PriceOnRequest,
        decimal? SalePrice,
        DateTime? SaleStartDate,
        DateTime? SaleEndDate,
        string? PackageSize,
        string? Brand,
        string StockStatus,
        string? VariantGroup,
        string? MainImageUrl,
        List<string> CategorySlugs,
        bool RequiresPrescription);

    private sealed record VariantRow(
        string Name,
        string Slug,
        string? PackageSize,
        decimal? Price,
        bool PriceOnRequest,
        decimal? SalePrice,
        DateTime? SaleStartDate,
        DateTime? SaleEndDate,
        string StockStatus);

    public static void MapProductEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/products", GetProducts);
        app.MapGet("/api/products/{slug}", GetProductBySlug);
        app.MapGet("/api/products/{slug}/related", GetRelatedProducts);
        app.MapGet("/api/categories", GetCategories);
    }

    private static (int? DiscountPercent, string? SaleEndsOn, int? SaleDaysLeft, decimal? Savings) ComputeSaleFields(
        decimal? price, decimal? salePrice, DateTime? saleStart, DateTime? saleEnd, DateTime now, ISalePricingService pricing)
    {
        var active = pricing.IsSaleActive(price, salePrice, saleStart, saleEnd, now);
        return (
            active ? pricing.GetDiscountPercent(price, salePrice) : null,
            active ? SaleDateHelper.ToLocalDateString(saleEnd) : null,
            active ? SaleDateHelper.DaysLeft(saleEnd, now) : null,
            active ? pricing.GetSavings(price, salePrice) : null);
    }

    private static async Task<IResult> GetProducts(
        VetCareDbContext db,
        ISalePricingService pricing,
        string? category,
        string? q,
        decimal? minPrice,
        decimal? maxPrice,
        string? sort,
        bool featured = false,
        bool onSale = false,
        int page = 1,
        int pageSize = DefaultPageSize)
    {
        if (minPrice is < 0 || maxPrice is < 0)
        {
            return Results.BadRequest(new { error = "minPrice and maxPrice must not be negative." });
        }

        if (minPrice is not null && maxPrice is not null && minPrice > maxPrice)
        {
            return Results.BadRequest(new { error = "minPrice must not be greater than maxPrice." });
        }

        page = page < 1 ? 1 : page;
        pageSize = pageSize < 1 ? DefaultPageSize : Math.Min(pageSize, MaxPageSize);

        var now = DateTime.UtcNow;
        var query = db.Products.AsNoTracking().Where(p => p.IsActive);

        var normalizedCategory = category?.Trim().ToLowerInvariant();
        if (normalizedCategory == "akcije")
        {
            query = query.Where(pricing.IsSaleActiveExpression(now));
        }
        else if (!string.IsNullOrEmpty(normalizedCategory))
        {
            var categoryExists = await db.Categories.AnyAsync(c => c.Slug == normalizedCategory);
            if (!categoryExists)
            {
                return Results.Ok(new PagedResult<ProductListItemDto>([], 0, page, pageSize));
            }

            query = query.Where(p => p.ProductCategories.Any(pc => pc.Category.Slug == normalizedCategory));
        }

        if (!string.IsNullOrWhiteSpace(q))
        {
            var foldedQuery = FoldDiacritics(q);
            query = query.Where(p =>
                EF.Functions.ILike(p.Name, $"%{q}%")
                || (p.Brand != null && EF.Functions.ILike(p.Brand, $"%{q}%"))
                || p.Name.ToLower().Replace("č", "c").Replace("ć", "c").Replace("š", "s").Replace("ž", "z").Replace("đ", "d").Contains(foldedQuery)
                || (p.Brand != null && p.Brand.ToLower().Replace("č", "c").Replace("ć", "c").Replace("š", "s").Replace("ž", "z").Replace("đ", "d").Contains(foldedQuery)));
        }

        if (featured)
        {
            query = query.Where(p => p.IsFeatured);
        }

        if (onSale)
        {
            query = query.Where(pricing.IsSaleActiveExpression(now));
        }

        if (minPrice is not null)
        {
            query = query.Where(pricing.EffectivePriceAtLeastExpression(minPrice.Value, now));
        }

        if (maxPrice is not null)
        {
            query = query.Where(pricing.EffectivePriceAtMostExpression(maxPrice.Value, now));
        }

        var totalCount = await query.CountAsync();

        var normalizedSort = sort?.Trim().ToLowerInvariant();
        IOrderedQueryable<Models.Product> ordered;
        if (normalizedSort == "preporuceno")
        {
            ordered = query
                .OrderBy(pricing.RecommendedRankExpression(now))
                .ThenByDescending(pricing.RecommendedDiscountExpression(now))
                .ThenBy(p => p.Name);
        }
        else
        {
            ordered = query.OrderBy(p => p.StockStatus == Models.StockStatus.Nedostupno ? 1 : 0);
            ordered = normalizedSort switch
            {
                "name" => ordered.ThenBy(p => p.Name),
                "name-desc" => ordered.ThenByDescending(p => p.Name),
                "price-asc" => ordered.ThenBy(pricing.EffectivePriceExpression(now)),
                "price-desc" => ordered.ThenByDescending(pricing.EffectivePriceExpression(now)),
                "discount-desc" => ordered.ThenByDescending(pricing.DiscountFractionExpression(now)).ThenBy(p => p.Name),
                _ => ordered.ThenByDescending(p => p.CreatedAt),
            };
        }

        var rows = await ordered
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(p => new ProductCardRow(
                p.Id,
                p.Name,
                p.Slug,
                p.Price,
                p.PriceOnRequest,
                p.SalePrice,
                p.SaleStartDate,
                p.SaleEndDate,
                p.PackageSize,
                p.Brand,
                p.StockStatus,
                p.VariantGroup,
                p.Images.Where(i => i.SortOrder == 0).Select(i => "/product-images/" + i.FileName).FirstOrDefault(),
                p.ProductCategories.Select(pc => pc.Category.Slug).ToList(),
                p.RequiresPrescription))
            .ToListAsync();

        var items = rows.Select(r =>
        {
            var sale = ComputeSaleFields(r.Price, r.SalePrice, r.SaleStartDate, r.SaleEndDate, now, pricing);
            return new ProductListItemDto(
                r.Id,
                r.Name,
                r.Slug,
                pricing.GetEffectivePrice(r.Price, r.PriceOnRequest, r.SalePrice, r.SaleStartDate, r.SaleEndDate, now),
                r.PriceOnRequest,
                pricing.GetDisplayOldPrice(r.Price, r.SalePrice, r.SaleStartDate, r.SaleEndDate, now),
                sale.DiscountPercent,
                sale.SaleEndsOn,
                sale.SaleDaysLeft,
                sale.Savings,
                r.PackageSize,
                r.Brand,
                r.StockStatus,
                r.VariantGroup,
                r.MainImageUrl,
                r.CategorySlugs,
                r.RequiresPrescription);
        }).ToList();

        return Results.Ok(new PagedResult<ProductListItemDto>(items, totalCount, page, pageSize));
    }

    private static async Task<IResult> GetProductBySlug(string slug, VetCareDbContext db, ISalePricingService pricing)
    {
        var now = DateTime.UtcNow;

        var row = await db.Products
            .AsNoTracking()
            .Where(p => p.Slug == slug && p.IsActive)
            .Select(p => new
            {
                p.Id,
                p.Name,
                p.Slug,
                p.Price,
                p.PriceOnRequest,
                p.SalePrice,
                p.SaleStartDate,
                p.SaleEndDate,
                p.Description,
                p.PackageSize,
                p.Brand,
                p.StockStatus,
                p.VariantGroup,
                p.RequiresPrescription,
                ImageUrls = p.Images.OrderBy(i => i.SortOrder).Select(i => "/product-images/" + i.FileName).ToList(),
                Categories = p.ProductCategories.Select(pc => new ProductCategoryDto(pc.Category.Slug, pc.Category.Name)).ToList(),
            })
            .FirstOrDefaultAsync();

        if (row is null)
        {
            return Results.NotFound();
        }

        var variants = new List<ProductVariantDto>();
        if (row.VariantGroup is not null)
        {
            var variantRows = await db.Products
                .AsNoTracking()
                .Where(p => p.VariantGroup == row.VariantGroup && p.Id != row.Id && p.IsActive)
                .Select(p => new VariantRow(
                    p.Name,
                    p.Slug,
                    p.PackageSize,
                    p.Price,
                    p.PriceOnRequest,
                    p.SalePrice,
                    p.SaleStartDate,
                    p.SaleEndDate,
                    p.StockStatus))
                .ToListAsync();

            variants = variantRows
                .Select(v => new ProductVariantDto(
                    v.Name,
                    v.Slug,
                    v.PackageSize,
                    pricing.GetEffectivePrice(v.Price, v.PriceOnRequest, v.SalePrice, v.SaleStartDate, v.SaleEndDate, now),
                    v.StockStatus))
                .ToList();
        }

        var detailSale = ComputeSaleFields(row.Price, row.SalePrice, row.SaleStartDate, row.SaleEndDate, now, pricing);

        var dto = new ProductDetailDto(
            row.Id,
            row.Name,
            row.Slug,
            pricing.GetEffectivePrice(row.Price, row.PriceOnRequest, row.SalePrice, row.SaleStartDate, row.SaleEndDate, now),
            row.PriceOnRequest,
            pricing.GetDisplayOldPrice(row.Price, row.SalePrice, row.SaleStartDate, row.SaleEndDate, now),
            detailSale.DiscountPercent,
            detailSale.SaleEndsOn,
            detailSale.SaleDaysLeft,
            detailSale.Savings,
            row.PackageSize,
            row.Brand,
            row.StockStatus,
            row.VariantGroup,
            row.Description,
            row.ImageUrls,
            row.Categories,
            variants,
            row.RequiresPrescription);

        return Results.Ok(dto);
    }

    private static async Task<IResult> GetRelatedProducts(string slug, VetCareDbContext db, ISalePricingService pricing)
    {
        var now = DateTime.UtcNow;

        var product = await db.Products
            .AsNoTracking()
            .Where(p => p.Slug == slug && p.IsActive)
            .Select(p => new { p.Id })
            .FirstOrDefaultAsync();

        if (product is null)
        {
            return Results.NotFound();
        }

        var categoryIds = await db.ProductCategories
            .Where(pc => pc.ProductId == product.Id)
            .Select(pc => pc.CategoryId)
            .ToListAsync();

        if (categoryIds.Count == 0)
        {
            return Results.Ok(new List<RelatedProductDto>());
        }

        var rows = await db.Products
            .AsNoTracking()
            .Where(p => p.IsActive && p.Id != product.Id && p.ProductCategories.Any(pc => categoryIds.Contains(pc.CategoryId)))
            .OrderByDescending(p => p.ProductCategories.Count(pc => categoryIds.Contains(pc.CategoryId)))
            .ThenByDescending(p => p.CreatedAt)
            .Take(4)
            .Select(p => new ProductCardRow(
                p.Id,
                p.Name,
                p.Slug,
                p.Price,
                p.PriceOnRequest,
                p.SalePrice,
                p.SaleStartDate,
                p.SaleEndDate,
                p.PackageSize,
                p.Brand,
                p.StockStatus,
                p.VariantGroup,
                p.Images.Where(i => i.SortOrder == 0).Select(i => "/product-images/" + i.FileName).FirstOrDefault(),
                new List<string>(),
                p.RequiresPrescription))
            .ToListAsync();

        var items = rows.Select(r =>
        {
            var sale = ComputeSaleFields(r.Price, r.SalePrice, r.SaleStartDate, r.SaleEndDate, now, pricing);
            return new RelatedProductDto(
                r.Id,
                r.Name,
                r.Slug,
                pricing.GetEffectivePrice(r.Price, r.PriceOnRequest, r.SalePrice, r.SaleStartDate, r.SaleEndDate, now),
                r.PriceOnRequest,
                pricing.GetDisplayOldPrice(r.Price, r.SalePrice, r.SaleStartDate, r.SaleEndDate, now),
                sale.DiscountPercent,
                sale.SaleEndsOn,
                sale.SaleDaysLeft,
                sale.Savings,
                r.PackageSize,
                r.Brand,
                r.StockStatus,
                r.MainImageUrl,
                r.RequiresPrescription);
        }).ToList();

        return Results.Ok(items);
    }

    private static async Task<IResult> GetCategories(VetCareDbContext db)
    {
        var categories = await db.Categories
            .AsNoTracking()
            .OrderBy(c => c.DisplayOrder)
            .Select(c => new CategoryDto(
                c.Name,
                c.Slug,
                c.ProductCategories.Count(pc => pc.Product.IsActive)))
            .ToListAsync();

        return Results.Ok(categories);
    }
}
