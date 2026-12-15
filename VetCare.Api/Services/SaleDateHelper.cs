namespace VetCare.Api.Services;

public static class SaleDateHelper
{
    public static readonly TimeZoneInfo StoreTimeZone = ResolveStoreTimeZone();

    private static TimeZoneInfo ResolveStoreTimeZone()
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById("Europe/Sarajevo");
        }
        catch (Exception primary) when (primary is TimeZoneNotFoundException or InvalidTimeZoneException)
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById("Central European Standard Time");
            }
            catch (Exception fallback) when (fallback is TimeZoneNotFoundException or InvalidTimeZoneException)
            {
                throw new InvalidOperationException(
                    "Vremenska zona 'Europe/Sarajevo' nije dostupna na ovom serveru, a ni zamjenska " +
                    "'Central European Standard Time'. Na Linuxu instalirajte paket tzdata; provjerite da " +
                    "globalizacija nije postavljena na invariant način rada.",
                    fallback);
            }
        }
    }

    public static DateTime? ToSaleStartUtc(DateTime? dateOnly)
    {
        if (dateOnly is null) return null;
        var localMidnight = DateTime.SpecifyKind(dateOnly.Value.Date, DateTimeKind.Unspecified);
        return TimeZoneInfo.ConvertTimeToUtc(localMidnight, StoreTimeZone);
    }

    public static DateTime? ToSaleEndUtc(DateTime? dateOnly)
    {
        if (dateOnly is null) return null;
        var localEndOfDay = DateTime.SpecifyKind(dateOnly.Value.Date.AddDays(1).AddTicks(-1), DateTimeKind.Unspecified);
        return TimeZoneInfo.ConvertTimeToUtc(localEndOfDay, StoreTimeZone);
    }

    public static string? ToLocalDateString(DateTime? utcInstant)
    {
        if (utcInstant is null) return null;
        var utc = DateTime.SpecifyKind(utcInstant.Value, DateTimeKind.Utc);
        var local = TimeZoneInfo.ConvertTimeFromUtc(utc, StoreTimeZone);
        return local.ToString("yyyy-MM-dd");
    }

    public static int? DaysLeft(DateTime? saleEndUtc, DateTime nowUtc)
    {
        if (saleEndUtc is null) return null;
        var endLocalDate = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(saleEndUtc.Value, DateTimeKind.Utc), StoreTimeZone).Date;
        var nowLocalDate = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(nowUtc, DateTimeKind.Utc), StoreTimeZone).Date;
        return Math.Max(0, (int)(endLocalDate - nowLocalDate).TotalDays);
    }

    public static int? DaysUntil(DateTime? saleStartUtc, DateTime nowUtc)
    {
        if (saleStartUtc is null) return null;
        var startLocalDate = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(saleStartUtc.Value, DateTimeKind.Utc), StoreTimeZone).Date;
        var nowLocalDate = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(nowUtc, DateTimeKind.Utc), StoreTimeZone).Date;
        return Math.Max(0, (int)(startLocalDate - nowLocalDate).TotalDays);
    }
}
