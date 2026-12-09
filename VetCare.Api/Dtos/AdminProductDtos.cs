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
