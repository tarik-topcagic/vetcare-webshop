namespace VetCare.Api.Services;

public record OutgoingEmail(
    string Subject,
    string TextBody,
    string? HtmlBody = null,
    string? ReplyToAddress = null,
    string? ReplyToName = null,
    string? ToAddress = null,
    string? LogContext = null,
    IReadOnlyList<EmailInlineImage>? InlineImages = null);

public enum EmailSendStatus
{
    Sent,
    NotConfigured,
    Failed,
}

public record EmailSendResult(EmailSendStatus Status, string? Error = null)
{
    public static EmailSendResult Sent() => new(EmailSendStatus.Sent);

    public static EmailSendResult NotConfigured() => new(EmailSendStatus.NotConfigured, "Email nije konfigurisan.");

    public static EmailSendResult Failed(string error) => new(EmailSendStatus.Failed, error);

    public static EmailSendResult Interrupted() => new(EmailSendStatus.Failed, "Slanje prekinuto zbog gašenja servera.");

    public static EmailSendResult QueueFull() => new(EmailSendStatus.Failed, "Red za slanje emailova je pun.");
}

public interface IEmailSender
{
    Task<EmailSendResult> SendAsync(OutgoingEmail email, CancellationToken cancellationToken = default);
}
