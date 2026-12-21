using System.Net;
using System.Net.Sockets;
using MailKit;
using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.Extensions.Options;
using MimeKit;

namespace VetCare.Api.Services;

public class SmtpEmailSender(IOptionsMonitor<EmailSettings> options, ILogger<SmtpEmailSender> logger) : IEmailSender
{
    private const int SmtpTimeoutMs = 5000;
    private const string FromDisplayName = "VetCare";

    public async Task<EmailSendResult> SendAsync(OutgoingEmail email, CancellationToken cancellationToken = default)
    {
        var settings = options.CurrentValue;
        if (!settings.IsConfigured)
        {
            return EmailSendResult.NotConfigured();
        }

        var username = settings.Username!.Trim();
        var toAddress = string.IsNullOrWhiteSpace(email.ToAddress) ? settings.To!.Trim() : email.ToAddress.Trim();
        var fromAddress = string.IsNullOrWhiteSpace(settings.From) ? username : settings.From.Trim();

        if (!TryParseAddress(toAddress, out var to) || !TryParseAddress(fromAddress, out var from))
        {
            return EmailSendResult.Failed("Neispravna adresa pošiljaoca ili primaoca u postavkama.");
        }

        var message = new MimeMessage();
        message.From.Add(new MailboxAddress(FromDisplayName, from));
        message.To.Add(new MailboxAddress(string.Empty, to));
        message.Subject = TextSanitizer.SingleLine(email.Subject);

        if (!string.IsNullOrWhiteSpace(email.ReplyToAddress) && TryParseAddress(email.ReplyToAddress, out var replyTo))
        {
            message.ReplyTo.Add(new MailboxAddress(TextSanitizer.SingleLine(email.ReplyToName), replyTo));
        }

        var body = new BodyBuilder { TextBody = email.TextBody };
        if (!string.IsNullOrEmpty(email.HtmlBody))
        {
            body.HtmlBody = email.HtmlBody;
        }

        message.Body = body.ToMessageBody();

        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeout.CancelAfter(SmtpTimeoutMs);

        try
        {
            using var client = new SmtpClient { Timeout = SmtpTimeoutMs };
            await client.ConnectAsync(settings.Host.Trim(), settings.Port, ResolveSecurity(settings), timeout.Token);
            await client.AuthenticateAsync(username, settings.AppPassword, timeout.Token);
            await client.SendAsync(message, timeout.Token);
            await client.DisconnectAsync(true, timeout.Token);
            return EmailSendResult.Sent();
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            var error = Describe(ex);
            logger.LogWarning("Slanje emaila nije uspjelo ({ExceptionType}): {Error}", ex.GetType().Name, error);
            return EmailSendResult.Failed(error);
        }
    }

    private static bool TryParseAddress(string value, out string address)
    {
        address = string.Empty;
        var cleaned = TextSanitizer.SingleLine(value);
        if (cleaned.Length == 0 || cleaned.Length > 200 || cleaned.Contains(' '))
        {
            return false;
        }

        if (!MailboxAddress.TryParse(ParserOptions.Default, cleaned, out var mailbox)
            || !string.IsNullOrEmpty(mailbox.Name)
            || !string.Equals(mailbox.Address, cleaned, StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        address = mailbox.Address;
        return true;
    }

    private static SecureSocketOptions ResolveSecurity(EmailSettings settings)
    {
        if (settings.Port == 465)
        {
            return SecureSocketOptions.SslOnConnect;
        }

        var host = settings.Host.Trim();
        var isLoopback = string.Equals(host, "localhost", StringComparison.OrdinalIgnoreCase)
            || (IPAddress.TryParse(host, out var ip) && IPAddress.IsLoopback(ip));

        return isLoopback ? SecureSocketOptions.StartTlsWhenAvailable : SecureSocketOptions.StartTls;
    }

    private static string Describe(Exception ex) => ex switch
    {
        OperationCanceledException or TimeoutException => "Isteklo vrijeme za slanje emaila.",
        AuthenticationException => "SMTP prijava nije uspjela.",
        SslHandshakeException => "TLS veza sa SMTP serverom nije uspjela.",
        SocketException => "Nije moguće povezati se sa SMTP serverom.",
        SmtpCommandException cmd => $"SMTP server je odbio poruku (kod {(int)cmd.StatusCode}).",
        SmtpProtocolException => "Greška u SMTP protokolu.",
        ServiceNotConnectedException => "Veza sa SMTP serverom je prekinuta.",
        _ => "Slanje emaila nije uspjelo.",
    };
}
