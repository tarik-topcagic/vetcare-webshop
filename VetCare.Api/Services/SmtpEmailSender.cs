using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Text.RegularExpressions;
using MailKit;
using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.Extensions.Options;
using MimeKit;

namespace VetCare.Api.Services;

public partial class SmtpEmailSender(IOptionsMonitor<EmailSettings> options, ILogger<SmtpEmailSender> logger) : IEmailSender
{
    private const string FromDisplayName = EmailLayout.Brand;
    private const string DefaultContext = "email";
    private const int LogMessageMax = 200;

    private enum Phase
    {
        Connect,
        Tls,
        Authenticate,
        Send,
    }

    private sealed class Timings
    {
        public long Connect { get; set; } = -1;

        public long Tls { get; set; } = -1;

        public long Authenticate { get; set; } = -1;

        public long Send { get; set; } = -1;

        public long Total { get; set; } = -1;
    }

    public async Task<EmailSendResult> SendAsync(OutgoingEmail email, CancellationToken cancellationToken = default)
    {
        var settings = options.CurrentValue;
        var context = string.IsNullOrWhiteSpace(email.LogContext) ? DefaultContext : email.LogContext;

        if (!settings.IsConfigured)
        {
            logger.LogWarning("Email {Context}: nije poslan, slanje emaila nije konfigurisano.", context);
            return EmailSendResult.NotConfigured();
        }

        var username = settings.Username!.Trim();
        var toAddress = string.IsNullOrWhiteSpace(email.ToAddress) ? settings.To!.Trim() : email.ToAddress.Trim();
        var fromAddress = string.IsNullOrWhiteSpace(settings.From) ? username : settings.From.Trim();

        if (!TryParseAddress(toAddress, out var to) || !TryParseAddress(fromAddress, out var from))
        {
            logger.LogWarning("Email {Context}: nije poslan, adresa pošiljaoca ili primaoca nije ispravna.", context);
            return EmailSendResult.Failed("Neispravna adresa pošiljaoca ili primaoca u postavkama.");
        }

        var message = BuildMessage(email, from, to);
        var host = settings.Host.Trim();
        var timeout = settings.SmtpTimeout;
        var timings = new Timings();
        var phase = Phase.Connect;
        var total = Stopwatch.StartNew();

        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        deadline.CancelAfter(timeout);

        try
        {
            using var client = new SmtpClient
            {
                Timeout = (int)timeout.TotalMilliseconds,
                CheckCertificateRevocation = settings.CheckCertificateRevocation,
            };

            var step = Stopwatch.StartNew();
            using var socket = await OpenSocketAsync(host, settings.Port, deadline.Token);
            timings.Connect = step.ElapsedMilliseconds;

            phase = Phase.Tls;
            step.Restart();
            await client.ConnectAsync(socket, host, settings.Port, ResolveSecurity(settings), deadline.Token);
            timings.Tls = step.ElapsedMilliseconds;

            phase = Phase.Authenticate;
            step.Restart();
            await client.AuthenticateAsync(username, settings.AppPassword, deadline.Token);
            timings.Authenticate = step.ElapsedMilliseconds;

            phase = Phase.Send;
            step.Restart();
            await client.SendAsync(message, deadline.Token);
            timings.Send = step.ElapsedMilliseconds;
            timings.Total = total.ElapsedMilliseconds;

            await DisconnectQuietlyAsync(client);

            logger.LogInformation(
                "Email {Context}: poslan za {TotalMs} ms (povezivanje {ConnectMs} ms, pozdrav i TLS {TlsMs} ms, prijava {AuthMs} ms, slanje {SendMs} ms, TLS {Secure}, provjera opoziva certifikata {RevocationCheck}).",
                context,
                timings.Total,
                timings.Connect,
                timings.Tls,
                timings.Authenticate,
                timings.Send,
                client.IsSecure,
                settings.CheckCertificateRevocation);

            return EmailSendResult.Sent();
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            timings.Total = total.ElapsedMilliseconds;
            var timedOut = deadline.IsCancellationRequested && !cancellationToken.IsCancellationRequested;
            var interrupted = cancellationToken.IsCancellationRequested;
            var error = interrupted
                ? EmailSendResult.Interrupted().Error!
                : Describe(ex, phase, timedOut);

            logger.LogWarning(
                "Email {Context}: nije poslan nakon {TotalMs} ms u fazi {Phase} (povezivanje {ConnectMs} ms, pozdrav i TLS {TlsMs} ms, prijava {AuthMs} ms, slanje {SendMs} ms, ograničenje {TimeoutMs} ms). Greška: {Error} Izuzetak {ExceptionType}: {ExceptionMessage}",
                context,
                timings.Total,
                phase,
                timings.Connect,
                timings.Tls,
                timings.Authenticate,
                timings.Send,
                (long)timeout.TotalMilliseconds,
                error,
                ex.GetType().Name,
                Scrub(ex.Message, settings, from, to));

            return EmailSendResult.Failed(error);
        }
    }

    private static MimeMessage BuildMessage(OutgoingEmail email, string from, string to)
    {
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
            foreach (var image in email.InlineImages ?? [])
            {
                var resource = body.LinkedResources.Add(image.FileName, image.Content, ContentType.Parse(image.MediaType));
                resource.ContentId = image.ContentId;
            }
        }

        message.Body = body.ToMessageBody();
        return message;
    }

    private static async Task<Socket> OpenSocketAsync(string host, int port, CancellationToken cancellationToken)
    {
        var socket = new Socket(SocketType.Stream, ProtocolType.Tcp) { NoDelay = true };
        try
        {
            await socket.ConnectAsync(host, port, cancellationToken);
            return socket;
        }
        catch
        {
            socket.Dispose();
            throw;
        }
    }

    private static async Task DisconnectQuietlyAsync(SmtpClient client)
    {
        using var quit = new CancellationTokenSource(TimeSpan.FromSeconds(5));
        try
        {
            await client.DisconnectAsync(true, quit.Token);
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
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

    private static string PhaseLabel(Phase phase) => phase switch
    {
        Phase.Connect => "povezivanje",
        Phase.Tls => "pozdrav servera i TLS",
        Phase.Authenticate => "prijava",
        _ => "slanje",
    };

    private static string Describe(Exception ex, Phase phase, bool timedOut)
    {
        if (timedOut || ex is TimeoutException || ex.InnerException is TimeoutException
            || ex is IOException { InnerException: SocketException { SocketErrorCode: SocketError.TimedOut } })
        {
            return $"Isteklo vrijeme za slanje emaila ({PhaseLabel(phase)}).";
        }

        return ex switch
        {
            AuthenticationException => "SMTP prijava nije uspjela.",
            SslHandshakeException => "TLS veza sa SMTP serverom nije uspjela.",
            SocketException => "Nije moguće povezati se sa SMTP serverom.",
            SmtpCommandException cmd => $"SMTP server je odbio poruku (kod {(int)cmd.StatusCode}).",
            ServiceNotConnectedException or IOException => "Veza sa SMTP serverom je prekinuta.",
            SmtpProtocolException when ex.Message.Contains("disconnected", StringComparison.OrdinalIgnoreCase) => "Veza sa SMTP serverom je prekinuta.",
            SmtpProtocolException => "Greška u SMTP protokolu.",
            _ => "Slanje emaila nije uspjelo.",
        };
    }

    private static string Scrub(string? text, EmailSettings settings, string from, string to)
    {
        if (string.IsNullOrEmpty(text))
        {
            return string.Empty;
        }

        var cleaned = text;
        foreach (var secret in new[] { settings.AppPassword, settings.Username, from, to })
        {
            if (!string.IsNullOrWhiteSpace(secret) && secret.Trim().Length >= 3)
            {
                cleaned = cleaned.Replace(secret.Trim(), "***", StringComparison.OrdinalIgnoreCase);
            }
        }

        cleaned = EmailPattern().Replace(cleaned, "***");
        cleaned = TextSanitizer.SingleLine(cleaned);
        return cleaned.Length > LogMessageMax ? cleaned[..LogMessageMax] : cleaned;
    }

    [GeneratedRegex(@"[^\s<>""'@]+@[^\s<>""'@]+", RegexOptions.CultureInvariant)]
    private static partial Regex EmailPattern();
}
