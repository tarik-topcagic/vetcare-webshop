namespace VetCare.Api.Dtos;

public record OrderItemRequest(int? ProductId, int? Quantity);

public record OrderRequest(
    string? Name,
    string? Phone,
    string? Email,
    string? Address,
    string? City,
    string? Note,
    string? Website,
    long? ElapsedMs,
    List<OrderItemRequest?>? Items);

public record OrderLineDto(
    int ProductId,
    string Name,
    string? PackageSize,
    decimal UnitPrice,
    bool IsSalePrice,
    int Quantity,
    decimal LineTotal);

public record OrderCreatedDto(
    string OrderNumber,
    decimal Total,
    List<OrderLineDto> Items,
    bool ConfirmationSent);

public record OrderLineProblemDto(int ProductId, string Message);

public record CartProductDto(
    int Id,
    string Name,
    string Slug,
    decimal? Price,
    decimal? OldPrice,
    bool PriceOnRequest,
    string StockStatus,
    string? PackageSize,
    string? MainImageUrl,
    bool Orderable,
    bool RequiresPrescription);
