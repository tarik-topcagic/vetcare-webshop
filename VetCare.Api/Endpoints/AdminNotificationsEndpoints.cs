using VetCare.Api.Data;
using VetCare.Api.Dtos;

namespace VetCare.Api.Endpoints;

public static class AdminNotificationsEndpoints
{
    public static void MapAdminNotificationEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/admin/notifications").RequireAuthorization();
        group.MapGet("/summary", GetSummary);
    }

    private static async Task<IResult> GetSummary(VetCareDbContext db) =>
        Results.Ok(new AdminNotificationsSummaryDto(
            await AdminMessagesEndpoints.CountUnreadAsync(db),
            await AdminOrdersEndpoints.CountNewAsync(db)));
}
