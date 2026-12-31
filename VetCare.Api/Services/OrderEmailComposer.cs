using System.Globalization;
using VetCare.Api.Models;

namespace VetCare.Api.Services;

public static class OrderEmailComposer
{
    private const string Missing = "—";

    public const string OwnerPrescriptionNotice = "Narudžba sadrži proizvode na recept. Provjerite recept prije slanja.";

    public const string CustomerPrescriptionNotice =
        "Narudžba sadrži proizvode koji se izdaju na recept. Molimo Vas da nam pošaljete sliku ili sken recepta odgovorom na ovaj email, ili da nam recept dostavite u originalu. Narudžbu šaljemo nakon provjere recepta.";

    public static bool HasPrescriptionItems(Order order) => order.Items.Any(i => i.RequiresPrescription);

    public static OutgoingEmail ComposeOwner(Order order)
    {
        var localTime = TimeZoneInfo.ConvertTimeFromUtc(
            DateTime.SpecifyKind(order.CreatedAt, DateTimeKind.Utc),
            SaleDateHelper.StoreTimeZone);
        var time = localTime.ToString("dd.MM.yyyy. 'u' HH:mm", CultureInfo.InvariantCulture);
        var subject = $"Nova narudžba {order.OrderNumber}";

        var document = new EmailDocument(
            subject,
            [
                .. HasPrescriptionItems(order) ? new EmailBlock[] { new EmailCallout(OwnerPrescriptionNotice) } : [],
                new EmailTitle($"Nova narudžba s web shopa {EmailLayout.Brand}"),
                new EmailFields(null,
                [
                    new EmailField("Broj narudžbe", order.OrderNumber),
                    new EmailField("Vrijeme", time),
                ]),
                new EmailFields("Kupac",
                [
                    new EmailField("Ime i prezime", order.CustomerName),
                    new EmailField("Telefon", order.CustomerPhone, EmailSpanKind.Phone),
                    new EmailField("Email", order.CustomerEmail, EmailSpanKind.Email),
                    new EmailField("Adresa", order.Address),
                    new EmailField("Grad", order.City),
                ]),
                Items(order, "Proizvodi", headingColon: false, numbered: true, markSale: true),
                new EmailQuote("Napomena", string.IsNullOrEmpty(order.Note) ? Missing : order.Note),
            ]);

        return EmailLayout.Apply(
            new OutgoingEmail(
                Subject: subject,
                TextBody: string.Empty,
                ReplyToAddress: CustomerFieldRules.IsValidEmail(order.CustomerEmail) ? order.CustomerEmail : null,
                ReplyToName: order.CustomerName),
            document);
    }

    public static OutgoingEmail ComposeCustomer(Order order, string shopPhone, string? ownerAddress)
    {
        var subject = $"Vaša narudžba {order.OrderNumber}";
        var prescription = HasPrescriptionItems(order);

        var document = new EmailDocument(
            subject,
            [
                new EmailParagraph(
                    new EmailSpan("Poštovani/na "),
                    new EmailSpan(order.CustomerName, EmailSpanKind.Strong),
                    new EmailSpan(",")),
                new EmailParagraph(
                    new EmailSpan("uspješno smo primili Vašu narudžbu broj "),
                    new EmailSpan(order.OrderNumber, EmailSpanKind.Strong),
                    new EmailSpan(".")),
                Items(order, "Naručeni proizvodi", headingColon: true, numbered: false, markSale: false),
                new EmailParagraph(new EmailSpan("Plaćanje gotovinom prilikom preuzimanja paketa.")),
                new EmailParagraph(new EmailSpan("Po potrebi ćemo Vas kontaktirati u vezi s ovom narudžbom.")),
                .. prescription ? new EmailBlock[] { new EmailCallout(CustomerPrescriptionNotice) } : [],
                new EmailParagraph(
                    new EmailSpan("Za pitanja nas možete nazvati na "),
                    new EmailSpan(shopPhone, EmailSpanKind.Phone),
                    new EmailSpan(prescription ? " ili odgovoriti na ovaj email." : ".")),
                new EmailParagraph(new EmailSpan("Hvala Vam na narudžbi i ukazanom povjerenju.")),
            ],
            $"{EmailLayout.Brand} veterinarska apoteka");

        return EmailLayout.Apply(
            new OutgoingEmail(
                Subject: subject,
                TextBody: string.Empty,
                ReplyToAddress: string.IsNullOrWhiteSpace(ownerAddress) ? null : ownerAddress.Trim(),
                ReplyToName: EmailLayout.Brand,
                ToAddress: order.CustomerEmail),
            document);
    }

    private static EmailItems Items(Order order, string heading, bool headingColon, bool numbered, bool markSale) =>
        new(
            heading,
            headingColon,
            numbered,
            markSale,
            order.Items
                .Select(item => new EmailItem(
                    LineName(item),
                    item.Quantity,
                    FormatPrice(item.UnitPriceSnapshot),
                    FormatPrice(item.LineTotal),
                    item.IsSalePrice,
                    item.RequiresPrescription))
                .ToList(),
            "Ukupno",
            FormatPrice(order.TotalAmount));

    private static string LineName(OrderItem item) =>
        string.IsNullOrEmpty(item.PackageSizeSnapshot)
            ? item.ProductNameSnapshot
            : $"{item.ProductNameSnapshot} ({item.PackageSizeSnapshot})";

    public static string FormatPrice(decimal value) =>
        value.ToString("0.00", CultureInfo.InvariantCulture).Replace('.', ',') + " KM";
}
