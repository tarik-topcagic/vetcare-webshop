namespace VetCare.Api.Services;

public static class OrderEmailTracking
{
    public const int ErrorMax = 300;

    private const string FallbackError = "Slanje emaila nije uspjelo.";

    public static string ErrorText(EmailSendResult result)
    {
        var value = result.Error ?? FallbackError;
        return value.Length > ErrorMax ? value[..ErrorMax] : value;
    }
}
