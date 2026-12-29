using System.Text;
using Microsoft.EntityFrameworkCore;
using VetCare.Api.Data;
using VetCare.Api.Dtos;
using VetCare.Api.Services;

namespace VetCare.Api.Endpoints;

public static class AdminMessagesEndpoints
{
    private const int DefaultPageSize = 20;
    private const int MaxPageSize = 50;
    private const int MaxPage = 100_000;
    private const int MaxSearchLength = 100;
    private const int PreviewLength = 120;
    private const int PreviewFetchLength = PreviewLength * 2;

    private sealed record MessageRow(
        int Id,
        DateTime CreatedAt,
        string Name,
        string Topic,
        string MessageStart,
        bool IsRead,
        bool EmailSent,
        bool EmailFailed);

    public static void MapAdminMessageEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/admin/messages").RequireAuthorization();
        group.MapGet("", GetMessages);
        group.MapGet("/{id:int}", GetMessage);
        group.MapPost("/{id:int}/read", (int id, VetCareDbContext db) => SetReadState(id, true, db));
        group.MapPost("/{id:int}/unread", (int id, VetCareDbContext db) => SetReadState(id, false, db));
        group.MapPost("/read-all", MarkAllRead);
        group.MapDelete("/{id:int}", DeleteMessage);
    }

    private static string FoldDiacritics(string value) => value
        .ToLowerInvariant()
        .Replace("č", "c").Replace("ć", "c")
        .Replace("š", "s")
        .Replace("ž", "z")
        .Replace("đ", "d");

    private static string BuildPreview(string text)
    {
        var builder = new StringBuilder(text.Length);
        var pendingSpace = false;
        foreach (var ch in text)
        {
            if (char.IsWhiteSpace(ch))
            {
                pendingSpace = builder.Length > 0;
                continue;
            }

            if (pendingSpace)
            {
                builder.Append(' ');
                pendingSpace = false;
            }

            builder.Append(ch);
        }

        var collapsed = builder.ToString();
        if (collapsed.Length <= PreviewLength)
        {
            return collapsed;
        }

        var cut = collapsed[..PreviewLength];
        var lastSpace = cut.LastIndexOf(' ');
        if (lastSpace >= PreviewLength * 2 / 3)
        {
            cut = cut[..lastSpace];
        }

        return cut.TrimEnd(' ', ',', '.', ';', ':', '-') + "…";
    }

    internal static Task<int> CountUnreadAsync(VetCareDbContext db) =>
        db.ContactMessages.CountAsync(m => !m.IsRead);

    private static async Task<IResult> GetMessages(
        VetCareDbContext db,
        EmailQueue emailQueue,
        string? q,
        bool? unread,
        int page = 1,
        int pageSize = DefaultPageSize)
    {
        page = Math.Clamp(page, 1, MaxPage);
        pageSize = pageSize < 1 ? DefaultPageSize : Math.Min(pageSize, MaxPageSize);

        var query = db.ContactMessages.AsNoTracking().AsQueryable();

        if (unread == true)
        {
            query = query.Where(m => !m.IsRead);
        }

        var search = q?.Trim();
        if (!string.IsNullOrEmpty(search))
        {
            if (search.Length > MaxSearchLength)
            {
                search = search[..MaxSearchLength];
            }

            var folded = FoldDiacritics(search);
            query = query.Where(m =>
                m.Name.ToLower().Replace("č", "c").Replace("ć", "c").Replace("š", "s").Replace("ž", "z").Replace("đ", "d").Contains(folded)
                || m.Topic.ToLower().Replace("č", "c").Replace("ć", "c").Replace("š", "s").Replace("ž", "z").Replace("đ", "d").Contains(folded)
                || m.Message.ToLower().Replace("č", "c").Replace("ć", "c").Replace("š", "s").Replace("ž", "z").Replace("đ", "d").Contains(folded)
                || (m.Email != null && m.Email.ToLower().Contains(folded))
                || (m.Phone != null && m.Phone.Contains(search)));
        }

        var total = await query.CountAsync();
        var totalPages = total == 0 ? 0 : (int)Math.Ceiling(total / (double)pageSize);

        var rows = await query
            .OrderByDescending(m => m.CreatedAt)
            .ThenByDescending(m => m.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(m => new MessageRow(
                m.Id,
                m.CreatedAt,
                m.Name,
                m.Topic,
                m.Message.Substring(0, PreviewFetchLength),
                m.IsRead,
                m.EmailSentAt != null,
                m.EmailError != null))
            .ToListAsync();

        var items = rows
            .Select(r => new AdminMessageListItemDto(
                r.Id,
                r.CreatedAt,
                r.Name,
                r.Topic,
                BuildPreview(r.MessageStart),
                r.IsRead,
                r.EmailSent,
                r.EmailFailed,
                EmailState(r.EmailSent, r.EmailFailed, r.Id, emailQueue)))
            .ToList();

        var unreadCount = await CountUnreadAsync(db);

        return Results.Ok(new AdminMessagesResultDto(items, total, page, pageSize, totalPages, unreadCount));
    }

    private static string EmailState(bool sent, bool failed, int id, EmailQueue emailQueue) =>
        AdminOrderEmailState.From(sent, failed, !sent && emailQueue.IsContactSending(id));

    private static async Task<IResult> GetMessage(int id, VetCareDbContext db, EmailQueue emailQueue)
    {
        var message = await db.ContactMessages
            .AsNoTracking()
            .Where(m => m.Id == id)
            .Select(m => new AdminMessageDetailDto(
                m.Id,
                m.CreatedAt,
                m.Name,
                m.Phone,
                m.Email,
                m.Topic,
                m.Message,
                m.IsRead,
                m.EmailSentAt,
                m.EmailError,
                string.Empty))
            .FirstOrDefaultAsync();

        if (message is null)
        {
            return Results.NotFound();
        }

        return Results.Ok(message with
        {
            EmailState = EmailState(message.EmailSentAt is not null, message.EmailError is not null, message.Id, emailQueue),
        });
    }

    private static async Task<IResult> SetReadState(int id, bool isRead, VetCareDbContext db)
    {
        var exists = await db.ContactMessages.AnyAsync(m => m.Id == id);
        if (!exists)
        {
            return Results.NotFound();
        }

        await db.ContactMessages
            .Where(m => m.Id == id && m.IsRead != isRead)
            .ExecuteUpdateAsync(s => s.SetProperty(m => m.IsRead, isRead));

        return Results.Ok(new AdminMessageReadStateDto(id, isRead, await CountUnreadAsync(db)));
    }

    private static async Task<IResult> MarkAllRead(VetCareDbContext db)
    {
        await db.ContactMessages
            .Where(m => !m.IsRead)
            .ExecuteUpdateAsync(s => s.SetProperty(m => m.IsRead, true));

        return Results.Ok(new AdminMessageUnreadCountDto(await CountUnreadAsync(db)));
    }

    private static async Task<IResult> DeleteMessage(int id, VetCareDbContext db)
    {
        var deleted = await db.ContactMessages
            .Where(m => m.Id == id)
            .ExecuteDeleteAsync();

        if (deleted == 0)
        {
            return Results.NotFound();
        }

        return Results.Ok(new AdminMessageUnreadCountDto(await CountUnreadAsync(db)));
    }
}
