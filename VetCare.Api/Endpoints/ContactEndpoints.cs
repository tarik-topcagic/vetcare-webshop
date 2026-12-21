using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.Extensions.Options;
using VetCare.Api.Data;
using VetCare.Api.Dtos;
using VetCare.Api.Models;
using VetCare.Api.Services;

namespace VetCare.Api.Endpoints;

public static partial class ContactEndpoints
{
    public const string Path = "/api/contact";
    public const int MaxBodyBytes = 8 * 1024;
    public const int MinFormMilliseconds = 3000;

    private const int NameMin = 2;
    private const int NameMax = 100;
    private const int MessageMin = 10;
    private const int MessageMax = 2000;
    private const int EmailMax = 200;
    private const int PhoneMin = 6;
    private const int PhoneMax = 25;
    private const int EmailErrorMax = 300;

    [GeneratedRegex(@"^[^@\s]+@[^@\s.]+(\.[^@\s.]+)+$")]
    private static partial Regex EmailPattern();

    [GeneratedRegex(@"^[0-9 +\-()/]+$")]
    private static partial Regex PhonePattern();

    public static void MapContactEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost(Path, Submit).AllowAnonymous();
    }

    private static void AddError(Dictionary<string, List<string>> errors, string field, string message)
    {
        if (!errors.TryGetValue(field, out var list))
        {
            list = [];
            errors[field] = list;
        }

        list.Add(message);
    }

    private static async Task<byte[]?> ReadLimitedBodyAsync(HttpRequest request, CancellationToken cancellationToken)
    {
        if (request.ContentLength > MaxBodyBytes)
        {
            return null;
        }

        using var buffer = new MemoryStream();
        var chunk = new byte[1024];
        int read;
        while ((read = await request.Body.ReadAsync(chunk, cancellationToken)) > 0)
        {
            if (buffer.Length + read > MaxBodyBytes)
            {
                return null;
            }

            buffer.Write(chunk, 0, read);
        }

        return buffer.ToArray();
    }

    private static async Task<IResult> Submit(
        HttpContext httpContext,
        VetCareDbContext db,
        IEmailSender emailSender,
        IOptions<JsonOptions> jsonOptions,
        ILoggerFactory loggerFactory)
    {
        var logger = loggerFactory.CreateLogger("VetCare.Api.Contact");

        if (!httpContext.Request.HasJsonContentType())
        {
            return Results.Json(new { error = "Neispravan format zahtjeva." }, statusCode: StatusCodes.Status415UnsupportedMediaType);
        }

        var body = await ReadLimitedBodyAsync(httpContext.Request, httpContext.RequestAborted);
        if (body is null)
        {
            return Results.Json(new { error = "Poruka je prevelika." }, statusCode: StatusCodes.Status413PayloadTooLarge);
        }

        ContactRequest? req;
        try
        {
            req = JsonSerializer.Deserialize<ContactRequest>(body, jsonOptions.Value.SerializerOptions);
        }
        catch (JsonException)
        {
            req = null;
        }

        if (req is null)
        {
            return Results.BadRequest(new { error = "Neispravan format zahtjeva." });
        }

        var accepted = Results.Ok(new { success = true });

        if (!string.IsNullOrWhiteSpace(req.Website) || (req.ElapsedMs ?? 0) < MinFormMilliseconds)
        {
            logger.LogInformation("Kontakt forma: zahtjev odbačen kao spam.");
            return accepted;
        }

        var name = TextSanitizer.SingleLine(req.Name);
        var phone = TextSanitizer.SingleLine(req.Phone);
        var email = TextSanitizer.SingleLine(req.Email);
        var topic = TextSanitizer.SingleLine(req.Topic);
        var message = TextSanitizer.MultiLine(req.Message);

        var errors = new Dictionary<string, List<string>>();

        if (name.Length == 0)
        {
            AddError(errors, "name", "Unesite ime i prezime.");
        }
        else if (name.Length < NameMin)
        {
            AddError(errors, "name", $"Ime i prezime mora imati najmanje {NameMin} znaka.");
        }
        else if (name.Length > NameMax)
        {
            AddError(errors, "name", $"Ime i prezime može imati najviše {NameMax} znakova.");
        }

        if (email.Length == 0)
        {
            AddError(errors, "email", "Unesite email adresu.");
        }
        else if (email.Length > EmailMax)
        {
            AddError(errors, "email", $"Email adresa može imati najviše {EmailMax} znakova.");
        }
        else if (!EmailPattern().IsMatch(email) || !System.Net.Mail.MailAddress.TryCreate(email, out _))
        {
            AddError(errors, "email", "Unesite ispravnu email adresu (npr. ime@primjer.ba).");
        }

        if (phone.Length == 0)
        {
            AddError(errors, "phone", "Unesite broj telefona.");
        }
        else if (!PhonePattern().IsMatch(phone))
        {
            AddError(errors, "phone", "Broj telefona može sadržavati samo cifre, razmake i znakove + - ( ) /.");
        }
        else if (phone.Length < PhoneMin || phone.Length > PhoneMax || phone.Count(char.IsAsciiDigit) < PhoneMin)
        {
            AddError(errors, "phone", $"Broj telefona mora imati od {PhoneMin} do {PhoneMax} znakova i najmanje {PhoneMin} cifara.");
        }

        if (!ContactTopics.All.Contains(topic))
        {
            AddError(errors, "topic", "Odaberite temu.");
        }

        if (message.Length == 0)
        {
            AddError(errors, "message", "Unesite poruku.");
        }
        else if (message.Length < MessageMin)
        {
            AddError(errors, "message", $"Poruka mora imati najmanje {MessageMin} znakova.");
        }
        else if (message.Length > MessageMax)
        {
            AddError(errors, "message", $"Poruka može imati najviše {MessageMax} znakova.");
        }

        if (errors.Count > 0)
        {
            return Results.BadRequest(new { errors });
        }

        var entity = new ContactMessage
        {
            CreatedAt = DateTime.UtcNow,
            Name = name,
            Phone = phone,
            Email = email,
            Topic = topic,
            Message = message,
        };

        db.ContactMessages.Add(entity);
        await db.SaveChangesAsync(CancellationToken.None);

        var result = await emailSender.SendAsync(ContactEmailComposer.Compose(entity), CancellationToken.None);

        if (result.Status == EmailSendStatus.Sent)
        {
            entity.EmailSentAt = DateTime.UtcNow;
        }
        else
        {
            var error = result.Error ?? "Slanje emaila nije uspjelo.";
            entity.EmailError = error.Length > EmailErrorMax ? error[..EmailErrorMax] : error;
            logger.LogWarning(
                "Kontakt poruka {MessageId} je sačuvana, ali obavijest emailom nije poslana: {EmailError}",
                entity.Id,
                entity.EmailError);
        }

        try
        {
            await db.SaveChangesAsync(CancellationToken.None);
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            logger.LogWarning("Status slanja emaila za kontakt poruku {MessageId} nije sačuvan ({ExceptionType}).", entity.Id, ex.GetType().Name);
        }

        return accepted;
    }
}
