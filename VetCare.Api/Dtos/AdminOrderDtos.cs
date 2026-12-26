namespace VetCare.Api.Dtos;

public static class AdminOrderEmailState
{
    public const string Sent = "sent";
    public const string Failed = "failed";
    public const string NotSent = "none";

    public static string From(DateTime? sentAt, bool failed) =>
        sentAt is not null ? Sent : failed ? Failed : NotSent;
}

public record AdminOrderListItemDto(
    int Id,
    string OrderNumber,
    DateTime CreatedAt,
    string CustomerName,
    string City,
    decimal Total,
    int LineCount,
    int PieceCount,
    string Status,
    string OwnerEmail,
    string CustomerEmail);

public record AdminOrdersResultDto(
    List<AdminOrderListItemDto> Items,
    int Total,
    int Page,
    int PageSize,
    int TotalPages,
    Dictionary<string, int> StatusCounts,
    int NewOrders);

public record AdminOrderLineDto(
    int Id,
    int? ProductId,
    string Name,
    string? PackageSize,
    decimal UnitPrice,
    bool IsSalePrice,
    int Quantity,
    decimal LineTotal);

public record AdminOrderEmailsDto(
    DateTime? OwnerEmailSentAt,
    string? OwnerEmailError,
    DateTime? CustomerEmailSentAt,
    string? CustomerEmailError);

public record AdminOrderDetailDto(
    int Id,
    string OrderNumber,
    DateTime CreatedAt,
    string Status,
    DateTime? StatusChangedAt,
    string CustomerName,
    string CustomerPhone,
    string CustomerEmail,
    string Address,
    string City,
    string? Note,
    decimal Total,
    List<AdminOrderLineDto> Items,
    AdminOrderEmailsDto Emails);

public record AdminOrderStatusRequest(string? Status);

public record AdminOrderStatusResultDto(int Id, string Status, DateTime? StatusChangedAt, int NewOrders);

public record AdminOrderNewCountDto(int NewOrders);

public record AdminOrderResendResultDto(AdminOrderEmailsDto Emails, bool OwnerAttempted, bool CustomerAttempted);
