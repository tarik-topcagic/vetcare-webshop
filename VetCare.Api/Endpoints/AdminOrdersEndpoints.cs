using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using VetCare.Api.Data;
using VetCare.Api.Dtos;
using VetCare.Api.Models;
using VetCare.Api.Services;

namespace VetCare.Api.Endpoints;

public static class AdminOrdersEndpoints
{
    private const int DefaultPageSize = 20;
    private const int MaxPageSize = 50;
    private const int MaxPage = 100_000;
    private const int MaxSearchLength = 100;

    public static void MapAdminOrderEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/admin/orders").RequireAuthorization();
        group.MapGet("", GetOrders);
        group.MapGet("/{id:int:min(1)}", GetOrder);
        group.MapPost("/{id:int:min(1)}/status", SetStatus);
        group.MapPost("/{id:int:min(1)}/resend-emails", ResendEmails);
        group.MapDelete("/{id:int:min(1)}", DeleteOrder);
    }

    internal static Task<int> CountNewAsync(VetCareDbContext db) =>
        db.Orders.CountAsync(o => o.Status == OrderStatus.Nova);

    private static string FoldDiacritics(string value) => value
        .ToLowerInvariant()
        .Replace("č", "c").Replace("ć", "c")
        .Replace("š", "s")
        .Replace("ž", "z")
        .Replace("đ", "d");

    private static AdminOrderEmailsDto ToEmails(Order order, OrderEmailSending sending) => new(
        order.OwnerEmailSentAt,
        order.OwnerEmailError,
        order.CustomerEmailSentAt,
        order.CustomerEmailError,
        sending.Owner && order.OwnerEmailSentAt is null,
        sending.Customer && order.CustomerEmailSentAt is null);

    private static async Task<IResult> GetOrders(
        VetCareDbContext db,
        OrderEmailResendGate gate,
        string? q,
        string? status,
        int page = 1,
        int pageSize = DefaultPageSize)
    {
        page = Math.Clamp(page, 1, MaxPage);
        pageSize = pageSize < 1 ? DefaultPageSize : Math.Min(pageSize, MaxPageSize);

        string? statusFilter = null;
        if (!string.IsNullOrEmpty(status))
        {
            statusFilter = OrderStatus.All.FirstOrDefault(s => s == status);
            if (statusFilter is null)
            {
                return Results.BadRequest(new { error = "Neispravan status." });
            }
        }

        var query = db.Orders.AsNoTracking().AsQueryable();

        var search = q?.Trim();
        if (!string.IsNullOrEmpty(search))
        {
            if (search.Length > MaxSearchLength)
            {
                search = search[..MaxSearchLength];
            }

            var folded = FoldDiacritics(search);
            query = query.Where(o =>
                o.OrderNumber.ToLower().Contains(folded)
                || o.CustomerName.ToLower().Replace("č", "c").Replace("ć", "c").Replace("š", "s").Replace("ž", "z").Replace("đ", "d").Contains(folded)
                || o.City.ToLower().Replace("č", "c").Replace("ć", "c").Replace("š", "s").Replace("ž", "z").Replace("đ", "d").Contains(folded)
                || o.Address.ToLower().Replace("č", "c").Replace("ć", "c").Replace("š", "s").Replace("ž", "z").Replace("đ", "d").Contains(folded)
                || o.CustomerEmail.ToLower().Contains(folded)
                || o.CustomerPhone.Contains(search));
        }

        var grouped = await query
            .GroupBy(o => o.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToListAsync();

        var statusCounts = new Dictionary<string, int> { ["all"] = grouped.Sum(g => g.Count) };
        foreach (var key in OrderStatus.All)
        {
            statusCounts[key] = grouped.FirstOrDefault(g => g.Status == key)?.Count ?? 0;
        }

        if (statusFilter is not null)
        {
            query = query.Where(o => o.Status == statusFilter);
        }

        var total = statusFilter is null ? statusCounts["all"] : statusCounts[statusFilter];
        var totalPages = total == 0 ? 0 : (int)Math.Ceiling(total / (double)pageSize);

        var items = await query
            .OrderByDescending(o => o.CreatedAt)
            .ThenByDescending(o => o.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(o => new
            {
                o.Id,
                o.OrderNumber,
                o.CreatedAt,
                o.CustomerName,
                o.City,
                o.TotalAmount,
                LineCount = o.Items.Count,
                PieceCount = o.Items.Sum(i => (int?)i.Quantity) ?? 0,
                o.Status,
                o.OwnerEmailSentAt,
                OwnerFailed = o.OwnerEmailError != null,
                o.CustomerEmailSentAt,
                CustomerFailed = o.CustomerEmailError != null,
                HasPrescriptionItems = o.Items.Any(i => i.RequiresPrescription),
            })
            .ToListAsync();

        var rows = items
            .Select(o =>
            {
                var sending = gate.GetSending(o.Id);
                return new AdminOrderListItemDto(
                    o.Id,
                    o.OrderNumber,
                    o.CreatedAt,
                    o.CustomerName,
                    o.City,
                    o.TotalAmount,
                    o.LineCount,
                    o.PieceCount,
                    o.Status,
                    AdminOrderEmailState.From(o.OwnerEmailSentAt, o.OwnerFailed, sending.Owner),
                    AdminOrderEmailState.From(o.CustomerEmailSentAt, o.CustomerFailed, sending.Customer),
                    o.HasPrescriptionItems);
            })
            .ToList();

        return Results.Ok(new AdminOrdersResultDto(
            rows, total, page, pageSize, totalPages, statusCounts, await CountNewAsync(db)));
    }

    private static async Task<IResult> GetOrder(int id, VetCareDbContext db, OrderEmailResendGate gate)
    {
        var order = await db.Orders
            .AsNoTracking()
            .Include(o => o.Items.OrderBy(i => i.Id))
            .FirstOrDefaultAsync(o => o.Id == id);

        if (order is null)
        {
            return Results.NotFound();
        }

        return Results.Ok(new AdminOrderDetailDto(
            order.Id,
            order.OrderNumber,
            order.CreatedAt,
            order.Status,
            order.StatusChangedAt,
            order.CustomerName,
            order.CustomerPhone,
            order.CustomerEmail,
            order.Address,
            order.City,
            order.Note,
            order.TotalAmount,
            order.Items.Select(i => new AdminOrderLineDto(
                i.Id,
                i.ProductId,
                i.ProductNameSnapshot,
                i.PackageSizeSnapshot,
                i.UnitPriceSnapshot,
                i.IsSalePrice,
                i.Quantity,
                i.LineTotal,
                i.RequiresPrescription)).ToList(),
            ToEmails(order, gate.GetSending(order.Id)),
            order.Items.Any(i => i.RequiresPrescription)));
    }

    private static async Task<IResult> SetStatus(
        int id,
        HttpContext httpContext,
        VetCareDbContext db,
        ILoggerFactory loggerFactory)
    {
        if (!httpContext.Request.HasJsonContentType())
        {
            return Results.Json(new { error = "Neispravan format zahtjeva." }, statusCode: StatusCodes.Status415UnsupportedMediaType);
        }

        AdminOrderStatusRequest? request;
        try
        {
            request = await httpContext.Request.ReadFromJsonAsync<AdminOrderStatusRequest>(httpContext.RequestAborted);
        }
        catch (JsonException)
        {
            request = null;
        }

        var status = OrderStatus.All.FirstOrDefault(s => s == request?.Status);
        if (status is null)
        {
            return Results.BadRequest(new { error = "Neispravan status." });
        }

        var order = await db.Orders.FirstOrDefaultAsync(o => o.Id == id);
        if (order is null)
        {
            return Results.NotFound();
        }

        if (order.Status != status)
        {
            order.Status = status;
            order.StatusChangedAt = DateTime.UtcNow;
            await db.SaveChangesAsync();
            loggerFactory.CreateLogger("VetCare.Api.AdminOrders")
                .LogInformation("Narudžba {OrderNumber} (id {OrderId}): status je promijenjen u {Status}.", order.OrderNumber, order.Id, status);
        }

        return Results.Ok(new AdminOrderStatusResultDto(order.Id, order.Status, order.StatusChangedAt, await CountNewAsync(db)));
    }

    private static async Task<IResult> ResendEmails(
        int id,
        HttpContext httpContext,
        VetCareDbContext db,
        EmailQueue emailQueue,
        OrderEmailResendGate gate,
        ILoggerFactory loggerFactory)
    {
        var initial = await LoadPendingAsync(db, id);
        if (initial is null)
        {
            return Results.NotFound();
        }

        if (initial is { Owner: false, Customer: false })
        {
            return Results.Conflict(new { error = "Oba e-maila su već poslana. Nema ništa za ponovno slanje." });
        }

        switch (gate.TryEnter(id, out var retryAfter))
        {
            case ResendGateResult.Busy:
                return Results.Conflict(new { error = "Slanje e-mailova za ovu narudžbu je već u toku." });
            case ResendGateResult.Limited:
                httpContext.Response.Headers.RetryAfter = Math.Max(1, (int)Math.Ceiling(retryAfter.TotalSeconds)).ToString();
                return Results.Json(
                    new { error = $"E-mailove za ovu narudžbu moguće je ponovo poslati najviše {OrderEmailResendGate.MaxAttempts} puta u sat vremena. Pokušajte kasnije." },
                    statusCode: StatusCodes.Status429TooManyRequests);
        }

        var queued = false;
        try
        {
            var pending = await LoadPendingAsync(db, id);
            if (pending is null)
            {
                return Results.NotFound();
            }

            if (pending is { Owner: false, Customer: false })
            {
                return Results.Conflict(new { error = "Oba e-maila su već poslana. Nema ništa za ponovno slanje." });
            }

            var job = EmailJob.ForOrder(id, pending.Owner, pending.Customer);
            gate.MarkSending(id, pending.Owner, pending.Customer);
            if (!emailQueue.TryEnqueue(job, out _))
            {
                return Results.Json(
                    new { error = "Red za slanje e-mailova je trenutno pun. Pokušajte ponovo za minutu." },
                    statusCode: StatusCodes.Status503ServiceUnavailable);
            }

            queued = true;
            var outcome = await job.Completion;

            var order = await db.Orders.AsNoTracking().FirstOrDefaultAsync(o => o.Id == id);
            if (order is null)
            {
                return Results.NotFound();
            }

            loggerFactory.CreateLogger("VetCare.Api.AdminOrders").LogInformation(
                "Narudžba {OrderNumber} (id {OrderId}): ponovno slanje, vlasnik {OwnerResult}, kupac {CustomerResult}.",
                order.OrderNumber,
                order.Id,
                outcome.Owner?.Status.ToString() ?? "-",
                outcome.Customer?.Status.ToString() ?? "-");

            return Results.Ok(new AdminOrderResendResultDto(
                ToEmails(order, gate.GetSending(order.Id)),
                pending.Owner,
                pending.Customer));
        }
        finally
        {
            if (!queued)
            {
                gate.Exit(id);
            }
        }
    }

    private sealed record PendingEmails(bool Owner, bool Customer);

    private static Task<PendingEmails?> LoadPendingAsync(VetCareDbContext db, int id) =>
        db.Orders
            .AsNoTracking()
            .Where(o => o.Id == id)
            .Select(o => new PendingEmails(o.OwnerEmailSentAt == null, o.CustomerEmailSentAt == null))
            .FirstOrDefaultAsync();

    private static async Task<IResult> DeleteOrder(
        int id,
        VetCareDbContext db,
        OrderEmailResendGate gate,
        ILoggerFactory loggerFactory)
    {
        var deleted = await db.Orders
            .Where(o => o.Id == id)
            .ExecuteDeleteAsync();

        if (deleted == 0)
        {
            return Results.NotFound();
        }

        gate.Forget(id);
        loggerFactory.CreateLogger("VetCare.Api.AdminOrders").LogInformation("Narudžba id {OrderId} je obrisana.", id);

        return Results.Ok(new AdminOrderNewCountDto(await CountNewAsync(db)));
    }
}
