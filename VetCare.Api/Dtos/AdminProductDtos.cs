namespace VetCare.Api.Dtos;

public record AdminProductListItemDto(
    int Id,
    string Name,
    string? Brand,
    string? ThumbnailUrl,
    decimal? Price,
    decimal? EffectivePrice,
    decimal? OldPrice,
    bool SaleActive,
    bool PriceOnRequest,
    string StockStatus,
    bool IsActive,
    bool IsFeatured,
    List<string> Categories,
    List<string> Problems);

public record AdminProductsResultDto(
    List<AdminProductListItemDto> Items,
    int Total,
    int Page,
    int PageSize,
    int TotalPages,
    Dictionary<string, int> StatusCounts);

public record AdminCategoryDto(int Id, string Name, string Slug, int ProductCount);

public record AdminQuickUpdateRequest(bool? IsActive, bool? IsFeatured, string? StockStatus);

public record AdminProductDetailDto(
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
    decimal? OldPrice,
    string? SaleStartDate,
    string? SaleEndDate,
    string StockStatus,
    bool IsActive,
    bool IsFeatured,
    string? ImageUrl,
    DateTime UpdatedAt);

public record AdminProductSaveRequest(
    string Name,
    string? Brand,
    string? PackageSize,
    string? Description,
    List<int> CategoryIds,
    string? VariantGroup,
    decimal? Price,
    bool PriceOnRequest,
    decimal? OldPrice,
    DateTime? SaleStartDate,
    DateTime? SaleEndDate,
    string StockStatus,
    bool IsActive,
    bool IsFeatured,
    DateTime? UpdatedAt);

public record AdminProductSaveResponseDto(AdminProductDetailDto Product, string? NameWarning);

public record AdminProductImageResultDto(string? ImageUrl, DateTime UpdatedAt);

public record AdminVariantGroupDto(string Name, int ProductCount);

public record AdminVariantGroupMemberDto(int Id, string Name, string? PackageSize);

public record AdminPricingPreviewRequest(
    decimal? Price,
    bool PriceOnRequest,
    decimal? OldPrice,
    DateTime? SaleStartDate,
    DateTime? SaleEndDate);

public record AdminPricingPreviewDto(decimal? CurrentPrice, decimal? DisplayOldPrice, bool SaleActive, bool PriceOnRequest);
