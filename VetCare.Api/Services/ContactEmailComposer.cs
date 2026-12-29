using System.Globalization;
using VetCare.Api.Models;

namespace VetCare.Api.Services;

public static class ContactEmailComposer
{
    private const string Missing = "—";

    public static OutgoingEmail Compose(ContactMessage message)
    {
        var topic = ContactTopics.All.Contains(message.Topic) ? message.Topic : ContactTopics.Other;
        var localTime = TimeZoneInfo.ConvertTimeFromUtc(
            DateTime.SpecifyKind(message.CreatedAt, DateTimeKind.Utc),
            SaleDateHelper.StoreTimeZone);
        var time = localTime.ToString("dd.MM.yyyy. 'u' HH:mm", CultureInfo.InvariantCulture);
        var subject = $"Nova poruka s web shopa: {topic}";

        var phone = string.IsNullOrEmpty(message.Phone) ? Missing : message.Phone;
        var email = string.IsNullOrEmpty(message.Email) ? Missing : message.Email;

        var document = new EmailDocument(
            subject,
            [
                new EmailTitle($"Nova poruka s web shopa {EmailLayout.Brand}"),
                new EmailFields(null,
                [
                    new EmailField("Ime i prezime", message.Name),
                    new EmailField("Telefon", phone, EmailSpanKind.Phone),
                    new EmailField("Email", email, EmailSpanKind.Email),
                    new EmailField("Tema", topic),
                    new EmailField("Vrijeme", time),
                ]),
                new EmailQuote("Poruka", message.Message),
            ]);

        return EmailLayout.Apply(
            new OutgoingEmail(
                Subject: subject,
                TextBody: string.Empty,
                ReplyToAddress: message.Email,
                ReplyToName: message.Name),
            document);
    }
}
