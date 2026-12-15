namespace VetCare.Api.Dtos;

public record LoginRequest(string Password);

public record AdminDashboardCountsDto(
    int ActiveProducts,
    int OnSale,
    int UpcomingSales,
    int Unavailable,
    int PriceOnRequest,
    int NeedsAttention);

public record AdminAttentionItemDto(int Id, string Name, string Slug, List<string> Problems);

public record AdminRecentProductDto(
    int Id,
    string Name,
    string Slug,
    decimal? Price,
    bool PriceOnRequest,
    string StockStatus,
    string? MainImageUrl);

public record AdminDashboardDto(
    AdminDashboardCountsDto Counts,
    List<AdminAttentionItemDto> Attention,
    List<AdminRecentProductDto> Recent);
