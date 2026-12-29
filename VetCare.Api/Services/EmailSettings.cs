namespace VetCare.Api.Services;

public class EmailSettings
{
    public const string SectionName = "Email";

    public string Host { get; set; } = "smtp.gmail.com";

    public int Port { get; set; } = 587;

    public string? Username { get; set; }

    public string? From { get; set; }

    public string? To { get; set; }

    public string? AppPassword { get; set; }

    public int TimeoutSeconds { get; set; } = 30;

    public int RequestWaitSeconds { get; set; } = 5;

    public bool CheckCertificateRevocation { get; set; } = true;

    public TimeSpan SmtpTimeout => TimeSpan.FromSeconds(Math.Clamp(TimeoutSeconds, 5, 120));

    public TimeSpan RequestWait => TimeSpan.FromSeconds(Math.Clamp(RequestWaitSeconds, 0, 30));

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(Host)
        && !string.IsNullOrWhiteSpace(Username)
        && !string.IsNullOrWhiteSpace(To)
        && !string.IsNullOrWhiteSpace(AppPassword);
}
