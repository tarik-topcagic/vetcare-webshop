namespace VetCare.Api.Dtos;

public record AdminMessageListItemDto(
    int Id,
    DateTime CreatedAt,
    string Name,
    string Topic,
    string Preview,
    bool IsRead,
    bool EmailSent,
    bool EmailFailed,
    string EmailState);

public record AdminMessagesResultDto(
    List<AdminMessageListItemDto> Items,
    int Total,
    int Page,
    int PageSize,
    int TotalPages,
    int UnreadCount);

public record AdminMessageDetailDto(
    int Id,
    DateTime CreatedAt,
    string Name,
    string? Phone,
    string? Email,
    string Topic,
    string Message,
    bool IsRead,
    DateTime? EmailSentAt,
    string? EmailError,
    string EmailState);

public record AdminMessageUnreadCountDto(int UnreadCount);

public record AdminMessageReadStateDto(int Id, bool IsRead, int UnreadCount);
