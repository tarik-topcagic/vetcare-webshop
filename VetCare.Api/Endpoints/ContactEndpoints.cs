using System.Text.Json;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.Extensions.Options;
using VetCare.Api.Data;
using VetCare.Api.Dtos;
using VetCare.Api.Models;
using VetCare.Api.Services;

namespace VetCare.Api.Endpoints;

public static class ContactEndpoints
{
    public const string Path = "/api/contact";
    public const int MaxBodyBytes = 8 * 1024;
    public const int MinFormMilliseconds = 3000;

    private const int MessageMin = 10;
    private const int MessageMax = 2000;
    private const int EmailErrorMax = 300;

    public static void MapContactEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost(Path, Submit).AllowAnonymous();
    }

    private static async Task<IResult> Submit(
        HttpContext httpContext,
        VetCareDbContext db,
        EmailQueue emailQueue,
        IOptionsMonitor<EmailSettings> emailOptions,
        IOptions<JsonOptions> jsonOptions,
        ILoggerFactory loggerFactory)
    {
        var logger = loggerFactory.CreateLogger("VetCare.Api.Contact");

        if (!httpContext.Request.HasJsonContentType())
        {
            return Results.Json(new { error = "Neispravan format zahtjeva." }, statusCode: StatusCodes.Status415UnsupportedMediaType);
        }

        var body = await LimitedBodyReader.ReadAsync(httpContext.Request, MaxBodyBytes, httpContext.RequestAborted);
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

        CustomerFieldRules.ValidateName(errors, "name", name);
        CustomerFieldRules.ValidateEmail(errors, "email", email);
        CustomerFieldRules.ValidatePhone(errors, "phone", phone);

        if (!ContactTopics.All.Contains(topic))
        {
            CustomerFieldRules.AddError(errors, "topic", "Odaberite temu.");
        }

        if (message.Length == 0)
        {
            CustomerFieldRules.AddError(errors, "message", "Unesite poruku.");
        }
        else if (message.Length < MessageMin)
        {
            CustomerFieldRules.AddError(errors, "message", $"Poruka mora imati najmanje {MessageMin} znakova.");
        }
        else if (message.Length > MessageMax)
        {
            CustomerFieldRules.AddError(errors, "message", $"Poruka može imati najviše {MessageMax} znakova.");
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

        var emailJob = EmailJob.ForContact(entity.Id);
        if (emailQueue.TryEnqueue(emailJob, out var rejection))
        {
            if (await emailJob.WaitAsync(emailOptions.CurrentValue.RequestWait) is null)
            {
                logger.LogInformation("Kontakt poruka {MessageId}: slanje emaila se nastavlja u pozadini.", entity.Id);
            }

            return accepted;
        }

        var error = rejection.Error ?? "Slanje emaila nije uspjelo.";
        entity.EmailError = error.Length > EmailErrorMax ? error[..EmailErrorMax] : error;
        logger.LogWarning(
            "Kontakt poruka {MessageId} je sačuvana, ali obavijest emailom nije poslana: {EmailError}",
            entity.Id,
            entity.EmailError);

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
