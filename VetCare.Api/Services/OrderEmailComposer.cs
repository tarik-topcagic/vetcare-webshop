using System.Globalization;
using System.Text;
using VetCare.Api.Models;

namespace VetCare.Api.Services;

public static class OrderEmailComposer
{
    private const string Missing = "—";

    public static OutgoingEmail ComposeOwner(Order order)
    {
        var localTime = TimeZoneInfo.ConvertTimeFromUtc(
            DateTime.SpecifyKind(order.CreatedAt, DateTimeKind.Utc),
            SaleDateHelper.StoreTimeZone);
        var time = localTime.ToString("dd.MM.yyyy. 'u' HH:mm", CultureInfo.InvariantCulture);

        var text = new StringBuilder()
            .Append("Nova narudžba s web stranice VetCare\n\n")
            .Append("Broj narudžbe: ").Append(order.OrderNumber).Append('\n')
            .Append("Vrijeme: ").Append(time).Append("\n\n")
            .Append("Kupac\n")
            .Append("Ime i prezime: ").Append(order.CustomerName).Append('\n')
            .Append("Telefon: ").Append(order.CustomerPhone).Append('\n')
            .Append("Email: ").Append(order.CustomerEmail).Append('\n')
            .Append("Adresa: ").Append(order.Address).Append('\n')
            .Append("Grad: ").Append(order.City).Append("\n\n")
            .Append("Proizvodi\n");

        var index = 1;
        foreach (var item in order.Items)
        {
            text.Append(index++).Append(". ").Append(LineName(item)).Append('\n')
                .Append("   ").Append(item.Quantity).Append(" × ").Append(FormatPrice(item.UnitPriceSnapshot))
                .Append(" = ").Append(FormatPrice(item.LineTotal));
            if (item.IsSalePrice)
            {
                text.Append(" (akcijska cijena)");
            }

            text.Append('\n');
        }

        text.Append("\nUkupno: ").Append(FormatPrice(order.TotalAmount)).Append("\n\n")
            .Append("Napomena:\n")
            .Append(string.IsNullOrEmpty(order.Note) ? Missing : order.Note).Append('\n');

        return new OutgoingEmail(
            Subject: $"Nova narudžba {order.OrderNumber}",
            TextBody: text.ToString(),
            ReplyToAddress: CustomerFieldRules.IsValidEmail(order.CustomerEmail) ? order.CustomerEmail : null,
            ReplyToName: order.CustomerName);
    }

    public static OutgoingEmail ComposeCustomer(Order order, string shopPhone, string? ownerAddress)
    {
        var text = new StringBuilder()
            .Append("Dobar dan,\n\n")
            .Append("hvala na narudžbi. Primili smo vašu narudžbu broj ").Append(order.OrderNumber).Append(".\n\n")
            .Append("Naručeni proizvodi:\n");

        foreach (var item in order.Items)
        {
            text.Append("- ").Append(LineName(item)).Append(": ")
                .Append(item.Quantity).Append(" × ").Append(FormatPrice(item.UnitPriceSnapshot))
                .Append(" = ").Append(FormatPrice(item.LineTotal)).Append('\n');
        }

        text.Append("\nUkupno: ").Append(FormatPrice(order.TotalAmount)).Append("\n\n")
            .Append("Kontaktirat ćemo vas u vezi s ovom narudžbom.\n\n")
            .Append("Za pitanja nas možete nazvati na ").Append(shopPhone).Append(" ili odgovoriti na ovaj email.\n\n")
            .Append("VetCare veterinarska apoteka\n");

        return new OutgoingEmail(
            Subject: $"Vaša narudžba {order.OrderNumber}",
            TextBody: text.ToString(),
            ReplyToAddress: string.IsNullOrWhiteSpace(ownerAddress) ? null : ownerAddress.Trim(),
            ReplyToName: "VetCare",
            ToAddress: order.CustomerEmail);
    }

    private static string LineName(OrderItem item) =>
        string.IsNullOrEmpty(item.PackageSizeSnapshot)
            ? item.ProductNameSnapshot
            : $"{item.ProductNameSnapshot} ({item.PackageSizeSnapshot})";

    public static string FormatPrice(decimal value) =>
        value.ToString("0.00", CultureInfo.InvariantCulture).Replace('.', ',') + " KM";
}
