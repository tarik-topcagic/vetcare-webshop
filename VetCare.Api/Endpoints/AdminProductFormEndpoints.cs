using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using SixLabors.ImageSharp;
using SixLabors.ImageSharp.Formats;
using SixLabors.ImageSharp.Formats.Jpeg;
using SixLabors.ImageSharp.Formats.Png;
using SixLabors.ImageSharp.Formats.Webp;
using SixLabors.ImageSharp.Memory;
using SixLabors.ImageSharp.Processing;
using VetCare.Api.Data;
using VetCare.Api.Dtos;
using VetCare.Api.Models;
using VetCare.Api.Services;

namespace VetCare.Api.Endpoints;

public static class AdminProductFormEndpoints
{
    private const long MaxImageBytes = 8 * 1024 * 1024;
    private const int MaxImageDimension = 800;
    private const int MaxDecodeDimension = 6000;
    private const int ImageQuality = 80;

    private static readonly DecoderOptions UploadDecoderOptions = new() { MaxFrames = 1 };

    public static void MapAdminProductFormEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/admin").RequireAuthorization();

        group.MapGet("/products/{id:int}", GetProductDetail);
        group.MapPost("/products", CreateProduct);
        group.MapPut("/products/{id:int}", UpdateProduct);

        group.MapPost("/products/{id:int}/image", UploadImage).DisableAntiforgery();
        group.MapDelete("/products/{id:int}/image", DeleteImage);

        group.MapGet("/variant-groups", GetVariantGroups);
        group.MapGet("/variant-groups/members", GetVariantGroupMembers);

        group.MapPost("/products/pricing-preview", PricingPreview);
    }

    private static string FoldDiacritics(string value) => value
        .ToLowerInvariant()
        .Replace("č", "c").Replace("ć", "c")
        .Replace("š", "s")
        .Replace("ž", "z")
        .Replace("đ", "d");

    private static string? NullIfBlank(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static string Slugify(string name)
    {
        var folded = FoldDiacritics(name);
        var sb = new StringBuilder();
        var lastWasDash = true;

        foreach (var ch in folded)
        {
            if (char.IsLetterOrDigit(ch))
            {
                sb.Append(ch);
                lastWasDash = false;
            }
            else if (!lastWasDash)
            {
                sb.Append('-');
                lastWasDash = true;
            }
        }

        var slug = sb.ToString().Trim('-');
        return slug.Length == 0 ? "proizvod" : slug;
    }

    private static async Task<string> MakeUniqueSlugAsync(VetCareDbContext db, string baseSlug, int? excludeId)
    {
        var slug = baseSlug;
        var n = 2;
        while (await db.Products.AnyAsync(p => p.Slug == slug && p.Id != excludeId))
        {
            slug = $"{baseSlug}-{n}";
            n++;
        }

        return slug;
    }

    private static void AddError(Dictionary<string, List<string>> errors, string field, string message)
    {
        if (!errors.TryGetValue(field, out var list))
        {
            list = [];
            errors[field] = list;
        }

        list.Add(message);
    }

    private static async Task<Dictionary<string, List<string>>> ValidateAsync(VetCareDbContext db, AdminProductSaveRequest req)
    {
        var errors = new Dictionary<string, List<string>>();

        if (string.IsNullOrWhiteSpace(req.Name))
        {
            AddError(errors, "name", "Naziv je obavezan.");
        }

        if (!Models.StockStatus.All.Contains(req.StockStatus))
        {
            AddError(errors, "stockStatus", "Nevažeći status zalihe.");
        }

        if (req.CategoryIds.Count > 0)
        {
            var existingIds = await db.Categories
                .Where(c => req.CategoryIds.Contains(c.Id))
                .Select(c => c.Id)
                .ToListAsync();
            if (existingIds.Count != req.CategoryIds.Distinct().Count())
            {
                AddError(errors, "categoryIds", "Odabrana kategorija ne postoji.");
            }
        }

        if (req.PriceOnRequest)
        {
            if (req.Price is not null)
            {
                AddError(errors, "price", "Cijena mora biti prazna kada je uključeno \"Na upit\".");
            }

            if (req.SalePrice is not null)
            {
                AddError(errors, "salePrice", "Akcijska cijena mora biti prazna kada je uključeno \"Na upit\".");
            }

            if (req.SaleStartDate is not null || req.SaleEndDate is not null)
            {
                AddError(errors, "saleStartDate", "Period akcije mora biti prazan kada je uključeno \"Na upit\".");
            }
        }
        else
        {
            if (req.Price is null)
            {
                AddError(errors, "price", "Cijena je obavezna.");
            }
            else
            {
                if (req.Price < 0)
                {
                    AddError(errors, "price", "Cijena ne može biti negativna.");
                }

                if (decimal.Round(req.Price.Value, 2) != req.Price.Value)
                {
                    AddError(errors, "price", "Cijena može imati najviše dvije decimale.");
                }
            }

            if (req.SalePrice is not null)
            {
                if (decimal.Round(req.SalePrice.Value, 2) != req.SalePrice.Value)
                {
                    AddError(errors, "salePrice", "Akcijska cijena može imati najviše dvije decimale.");
                }

                if (req.Price is not null && req.SalePrice >= req.Price)
                {
                    AddError(errors, "salePrice", "Akcijska cijena mora biti niža od cijene.");
                }
            }

            if (req.SaleStartDate is not null && req.SaleEndDate is not null && req.SaleEndDate < req.SaleStartDate)
            {
                AddError(errors, "saleEndDate", "Datum završetka akcije ne može biti prije datuma početka.");
            }
        }

        return errors;
    }

    private sealed record ProductDetailRow(
        int Id,
        string Name,
        string Slug,
        string? Brand,
        string? PackageSize,
        string Description,
        List<int> CategoryIds,
        string? VariantGroup,
        decimal? Price,
        bool PriceOnRequest,
        decimal? SalePrice,
        DateTime? SaleStartDate,
        DateTime? SaleEndDate,
        string StockStatus,
        bool IsActive,
        bool IsFeatured,
        bool RequiresPrescription,
        string? ImageUrl,
        DateTime UpdatedAt);

    private static async Task<AdminProductDetailDto?> LoadDetailAsync(VetCareDbContext db, int id)
    {
        var row = await db.Products
            .AsNoTracking()
            .Where(p => p.Id == id)
            .Select(p => new ProductDetailRow(
                p.Id,
                p.Name,
                p.Slug,
                p.Brand,
                p.PackageSize,
                p.Description,
                p.ProductCategories.Select(pc => pc.CategoryId).ToList(),
                p.VariantGroup,
                p.Price,
                p.PriceOnRequest,
                p.SalePrice,
                p.SaleStartDate,
                p.SaleEndDate,
                p.StockStatus,
                p.IsActive,
                p.IsFeatured,
                p.RequiresPrescription,
                p.Images.Where(i => i.SortOrder == 0).Select(i => "/product-images/" + i.FileName).FirstOrDefault(),
                p.UpdatedAt))
            .FirstOrDefaultAsync();

        if (row is null) return null;

        return new AdminProductDetailDto(
            row.Id,
            row.Name,
            row.Slug,
            row.Brand,
            row.PackageSize,
            row.Description,
            row.CategoryIds,
            row.VariantGroup,
            row.Price,
            row.PriceOnRequest,
            row.SalePrice,
            SaleDateHelper.ToLocalDateString(row.SaleStartDate),
            SaleDateHelper.ToLocalDateString(row.SaleEndDate),
            row.StockStatus,
            row.IsActive,
            row.IsFeatured,
            row.RequiresPrescription,
            row.ImageUrl,
            row.UpdatedAt);
    }

    private static void ApplyToProduct(Product product, AdminProductSaveRequest req, string trimmedName)
    {
        product.Name = trimmedName;
        product.Brand = NullIfBlank(req.Brand);
        product.PackageSize = NullIfBlank(req.PackageSize);
        product.Description = req.Description?.Trim() ?? string.Empty;
        product.VariantGroup = NullIfBlank(req.VariantGroup);
        product.Price = req.PriceOnRequest ? null : req.Price;
        product.PriceOnRequest = req.PriceOnRequest;
        product.SalePrice = req.PriceOnRequest ? null : req.SalePrice;
        product.SaleStartDate = req.PriceOnRequest ? null : SaleDateHelper.ToSaleStartUtc(req.SaleStartDate);
        product.SaleEndDate = req.PriceOnRequest ? null : SaleDateHelper.ToSaleEndUtc(req.SaleEndDate);
        product.StockStatus = req.StockStatus;
        product.IsActive = req.IsActive;
        product.IsFeatured = req.IsFeatured;
        product.RequiresPrescription = req.RequiresPrescription;
    }

    private static async Task<IResult> GetProductDetail(int id, VetCareDbContext db)
    {
        var dto = await LoadDetailAsync(db, id);
        return dto is null ? Results.NotFound() : Results.Ok(dto);
    }

    private static async Task<IResult> CreateProduct(AdminProductSaveRequest req, VetCareDbContext db)
    {
        var errors = await ValidateAsync(db, req);
        if (errors.Count > 0)
        {
            return Results.BadRequest(new { errors });
        }

        var trimmedName = req.Name.Trim();
        var nameWarning = await db.Products.AnyAsync(p => p.Name == trimmedName)
            ? "Proizvod sa ovim nazivom već postoji."
            : null;

        var slug = await MakeUniqueSlugAsync(db, Slugify(trimmedName), null);
        var now = DateTime.UtcNow;

        var product = new Product
        {
            Name = trimmedName,
            Slug = slug,
            CreatedAt = now,
            UpdatedAt = now,
        };
        ApplyToProduct(product, req, trimmedName);

        foreach (var categoryId in req.CategoryIds.Distinct())
        {
            product.ProductCategories.Add(new ProductCategory { CategoryId = categoryId });
        }

        db.Products.Add(product);
        await db.SaveChangesAsync();

        var dto = await LoadDetailAsync(db, product.Id);
        return Results.Ok(new AdminProductSaveResponseDto(dto!, nameWarning));
    }

    private static async Task<IResult> UpdateProduct(int id, AdminProductSaveRequest req, VetCareDbContext db)
    {
        var product = await db.Products
            .Include(p => p.ProductCategories)
            .FirstOrDefaultAsync(p => p.Id == id);
        if (product is null)
        {
            return Results.NotFound();
        }

        if (req.UpdatedAt is null || product.UpdatedAt != req.UpdatedAt.Value)
        {
            return Results.Json(
                new { error = "Proizvod je u međuvremenu izmijenjen od strane nekog drugog. Učitajte ga ponovo." },
                statusCode: StatusCodes.Status409Conflict);
        }

        var errors = await ValidateAsync(db, req);
        if (errors.Count > 0)
        {
            return Results.BadRequest(new { errors });
        }

        var trimmedName = req.Name.Trim();
        var nameWarning = await db.Products.AnyAsync(p => p.Name == trimmedName && p.Id != id)
            ? "Proizvod sa ovim nazivom već postoji."
            : null;

        ApplyToProduct(product, req, trimmedName);
        product.UpdatedAt = DateTime.UtcNow;

        var newCategoryIds = req.CategoryIds.Distinct().ToList();
        product.ProductCategories.RemoveAll(pc => !newCategoryIds.Contains(pc.CategoryId));
        var keptCategoryIds = product.ProductCategories.Select(pc => pc.CategoryId).ToHashSet();
        foreach (var categoryId in newCategoryIds.Where(cid => !keptCategoryIds.Contains(cid)))
        {
            product.ProductCategories.Add(new ProductCategory { CategoryId = categoryId });
        }

        await db.SaveChangesAsync();

        var dto = await LoadDetailAsync(db, product.Id);
        return Results.Ok(new AdminProductSaveResponseDto(dto!, nameWarning));
    }

    private static string ResolveProductImagesPath(IWebHostEnvironment env, IConfiguration config) =>
        Path.GetFullPath(Path.Combine(env.ContentRootPath, config["ProductImages:Path"] ?? "product-images"));

    private static async Task<IResult> UploadImage(
        int id,
        IFormFile? file,
        VetCareDbContext db,
        IWebHostEnvironment env,
        IConfiguration config)
    {
        if (file is null || file.Length == 0)
        {
            return Results.BadRequest(new { error = "Fajl nije priložen." });
        }

        if (file.Length > MaxImageBytes)
        {
            return Results.BadRequest(new { error = "Slika je previše velika (maksimalno 8 MB)." });
        }

        var product = await db.Products.Include(p => p.Images).FirstOrDefaultAsync(p => p.Id == id);
        if (product is null)
        {
            return Results.NotFound();
        }

        var buffer = new byte[file.Length];
        using (var bufferStream = new MemoryStream(buffer))
        {
            await file.CopyToAsync(bufferStream);
        }

        byte[] webpBytes;
        try
        {
            var format = Image.DetectFormat(buffer);

            if (format is not JpegFormat && format is not PngFormat && format is not WebpFormat)
            {
                return Results.BadRequest(new { error = "Fajl nije važeća slika (JPEG, PNG ili WebP)." });
            }

            var info = Image.Identify(buffer);
            if (info.Width > MaxDecodeDimension || info.Height > MaxDecodeDimension)
            {
                return Results.BadRequest(new { error = "Slika ima prevelike dimenzije." });
            }

            using var image = Image.Load(UploadDecoderOptions, buffer);

            image.Mutate(x => x.AutoOrient());
            image.Metadata.ExifProfile = null;
            image.Metadata.IccProfile = null;

            if (image.Width > MaxImageDimension || image.Height > MaxImageDimension)
            {
                image.Mutate(x => x.Resize(new ResizeOptions
                {
                    Mode = ResizeMode.Max,
                    Size = new Size(MaxImageDimension, MaxImageDimension),
                }));
            }

            using var outputStream = new MemoryStream();
            image.Save(outputStream, new WebpEncoder { Quality = ImageQuality });
            webpBytes = outputStream.ToArray();
        }
        catch (UnknownImageFormatException)
        {
            return Results.BadRequest(new { error = "Fajl nije važeća slika (JPEG, PNG ili WebP)." });
        }
        catch (InvalidImageContentException)
        {
            return Results.BadRequest(new { error = "Fajl nije važeća slika (JPEG, PNG ili WebP)." });
        }
        catch (InvalidMemoryOperationException)
        {
            return Results.BadRequest(new { error = "Slika ima prevelike dimenzije." });
        }

        var hash = Convert.ToHexString(SHA256.HashData(webpBytes)).ToLowerInvariant()[..16];
        var fileName = $"{product.Slug}-{hash}.webp";

        var imagesDir = ResolveProductImagesPath(env, config);
        Directory.CreateDirectory(imagesDir);
        var destPath = Path.Combine(imagesDir, fileName);

        var existingImage = product.Images.FirstOrDefault(i => i.SortOrder == 0);
        var oldFileName = existingImage?.FileName;

        if (oldFileName != fileName)
        {
            await File.WriteAllBytesAsync(destPath, webpBytes);

            try
            {
                if (existingImage is not null)
                {
                    existingImage.FileName = fileName;
                }
                else
                {
                    product.Images.Add(new ProductImage { FileName = fileName, SortOrder = 0 });
                }

                product.UpdatedAt = DateTime.UtcNow;
                await db.SaveChangesAsync();
            }
            catch
            {
                File.Delete(destPath);
                throw;
            }

            if (oldFileName is not null)
            {
                var stillReferenced = await db.ProductImages.AnyAsync(i => i.FileName == oldFileName);
                if (!stillReferenced)
                {
                    var oldPath = Path.Combine(imagesDir, oldFileName);
                    if (File.Exists(oldPath))
                    {
                        File.Delete(oldPath);
                    }
                }
            }
        }
        else
        {
            product.UpdatedAt = DateTime.UtcNow;
            await db.SaveChangesAsync();
        }

        return Results.Ok(new AdminProductImageResultDto("/product-images/" + fileName, product.UpdatedAt));
    }

    private static async Task<IResult> DeleteImage(int id, VetCareDbContext db, IWebHostEnvironment env, IConfiguration config)
    {
        var product = await db.Products.Include(p => p.Images).FirstOrDefaultAsync(p => p.Id == id);
        if (product is null)
        {
            return Results.NotFound();
        }

        var existingImage = product.Images.FirstOrDefault(i => i.SortOrder == 0);
        if (existingImage is null)
        {
            return Results.NotFound();
        }

        var fileName = existingImage.FileName;
        product.Images.Remove(existingImage);
        product.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();

        var stillReferenced = await db.ProductImages.AnyAsync(i => i.FileName == fileName);
        if (!stillReferenced)
        {
            var imagesDir = ResolveProductImagesPath(env, config);
            var path = Path.Combine(imagesDir, fileName);
            if (File.Exists(path))
            {
                File.Delete(path);
            }
        }

        return Results.Ok(new AdminProductImageResultDto(null, product.UpdatedAt));
    }

    private static async Task<IResult> GetVariantGroups(VetCareDbContext db)
    {
        var groups = await db.Products
            .Where(p => p.VariantGroup != null)
            .GroupBy(p => p.VariantGroup)
            .Select(g => new { Name = g.Key!, Count = g.Count() })
            .OrderBy(g => g.Name)
            .ToListAsync();

        return Results.Ok(groups.Select(g => new AdminVariantGroupDto(g.Name, g.Count)).ToList());
    }

    private static async Task<IResult> GetVariantGroupMembers(string group, int? excludeId, VetCareDbContext db)
    {
        var members = await db.Products
            .AsNoTracking()
            .Where(p => p.VariantGroup == group && p.Id != excludeId)
            .OrderBy(p => p.Name)
            .Select(p => new AdminVariantGroupMemberDto(p.Id, p.Name, p.PackageSize))
            .ToListAsync();

        return Results.Ok(members);
    }

    private static IResult PricingPreview(AdminPricingPreviewRequest req, ISalePricingService pricing)
    {
        var now = DateTime.UtcNow;
        var saleStart = SaleDateHelper.ToSaleStartUtc(req.SaleStartDate);
        var saleEnd = SaleDateHelper.ToSaleEndUtc(req.SaleEndDate);

        var state = pricing.GetSaleState(req.Price, req.PriceOnRequest, req.SalePrice, saleStart, saleEnd, now);
        var currentPrice = pricing.GetEffectivePrice(req.Price, req.PriceOnRequest, req.SalePrice, saleStart, saleEnd, now);
        var discountPercent = state == SaleState.None ? null : pricing.GetDiscountPercent(req.Price, req.SalePrice);
        var savings = state == SaleState.None ? null : pricing.GetSavings(req.Price, req.SalePrice);
        var daysUntilStart = state == SaleState.Upcoming ? SaleDateHelper.DaysUntil(saleStart, now) : null;

        return Results.Ok(new AdminPricingPreviewDto(
            state.ToString().ToLowerInvariant(),
            currentPrice,
            req.PriceOnRequest ? null : req.Price,
            req.SalePrice,
            discountPercent,
            savings,
            state == SaleState.None ? null : SaleDateHelper.ToLocalDateString(saleStart),
            state == SaleState.Active ? SaleDateHelper.ToLocalDateString(saleEnd) : null,
            daysUntilStart,
            req.PriceOnRequest));
    }
}
