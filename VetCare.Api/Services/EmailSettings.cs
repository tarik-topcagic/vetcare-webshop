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

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(Host)
        && !string.IsNullOrWhiteSpace(Username)
        && !string.IsNullOrWhiteSpace(To)
        && !string.IsNullOrWhiteSpace(AppPassword);
}
