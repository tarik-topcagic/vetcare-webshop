using VetCare.Api.Models;

namespace VetCare.Api.Services;

public static class OrderEmailTracking
{
    public const int ErrorMax = 300;

    private const string FallbackError = "Slanje emaila nije uspjelo.";

    public static void ApplyOwner(Order order, EmailSendResult result, DateTime now)
    {
        if (result.Status == EmailSendStatus.Sent)
        {
            order.OwnerEmailSentAt = now;
            order.OwnerEmailError = null;
        }
        else
        {
            order.OwnerEmailError = Truncate(result.Error ?? FallbackError);
        }
    }

    public static void ApplyCustomer(Order order, EmailSendResult result, DateTime now)
    {
        if (result.Status == EmailSendStatus.Sent)
        {
            order.CustomerEmailSentAt = now;
            order.CustomerEmailError = null;
        }
        else
        {
            order.CustomerEmailError = Truncate(result.Error ?? FallbackError);
        }
    }

    private static string Truncate(string value) => value.Length > ErrorMax ? value[..ErrorMax] : value;
}
