using System.Globalization;
using System.Net;
using System.Text;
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

        var phone = string.IsNullOrEmpty(message.Phone) ? Missing : message.Phone;
        var email = string.IsNullOrEmpty(message.Email) ? Missing : message.Email;

        var text = new StringBuilder()
            .Append("Nova poruka s web stranice VetCare\n\n")
            .Append("Ime i prezime: ").Append(message.Name).Append('\n')
            .Append("Telefon: ").Append(phone).Append('\n')
            .Append("Email: ").Append(email).Append('\n')
            .Append("Tema: ").Append(topic).Append('\n')
            .Append("Vrijeme: ").Append(time).Append('\n')
            .Append("\nPoruka:\n")
            .Append(message.Message).Append('\n')
            .ToString();

        var html = new StringBuilder()
            .Append("<!DOCTYPE html><html lang=\"bs\"><head><meta charset=\"utf-8\"><title>Nova poruka</title></head>")
            .Append("<body style=\"margin:0;padding:24px;background:#f6f3ea;font-family:Arial,Helvetica,sans-serif;color:#1f2a24;\">")
            .Append("<div style=\"max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e4ddcc;border-radius:12px;padding:24px;\">")
            .Append("<h1 style=\"margin:0 0 16px;font-size:20px;color:#163d2b;\">Nova poruka s web stranice</h1>")
            .Append("<table role=\"presentation\" style=\"border-collapse:collapse;width:100%;font-size:15px;line-height:1.5;\">")
            .Append(Row("Ime i prezime", message.Name))
            .Append(Row("Telefon", phone))
            .Append(Row("Email", email))
            .Append(Row("Tema", topic))
            .Append(Row("Vrijeme", time))
            .Append("</table>")
            .Append("<h2 style=\"margin:20px 0 8px;font-size:16px;color:#163d2b;\">Poruka</h2>")
            .Append("<div style=\"font-size:15px;line-height:1.6;white-space:pre-wrap;\">")
            .Append(Encode(message.Message).Replace("\n", "<br>"))
            .Append("</div></div></body></html>")
            .ToString();

        return new OutgoingEmail(
            Subject: $"Nova poruka s web stranice: {topic}",
            TextBody: text,
            HtmlBody: html,
            ReplyToAddress: message.Email,
            ReplyToName: message.Name);
    }

    private static string Row(string label, string value) =>
        "<tr><td style=\"padding:4px 12px 4px 0;color:#5b665f;white-space:nowrap;vertical-align:top;\">"
        + Encode(label)
        + "</td><td style=\"padding:4px 0;font-weight:600;\">"
        + Encode(value)
        + "</td></tr>";

    private static string Encode(string value) => WebUtility.HtmlEncode(value);
}
