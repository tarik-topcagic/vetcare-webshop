using System.Net;
using System.Text;

namespace VetCare.Api.Services;

public enum EmailSpanKind
{
    Plain,
    Strong,
    Phone,
    Email,
}

public sealed record EmailSpan(string Text, EmailSpanKind Kind = EmailSpanKind.Plain);

public sealed record EmailField(string Label, string Value, EmailSpanKind Kind = EmailSpanKind.Strong);

public sealed record EmailItem(string Name, int Quantity, string UnitPrice, string LineTotal, bool IsSale, bool RequiresPrescription = false);

public abstract record EmailBlock;

public sealed record EmailTitle(string Text) : EmailBlock;

public sealed record EmailParagraph(IReadOnlyList<EmailSpan> Spans) : EmailBlock
{
    public EmailParagraph(params EmailSpan[] spans)
        : this((IReadOnlyList<EmailSpan>)spans)
    {
    }
}

public sealed record EmailFields(string? Heading, IReadOnlyList<EmailField> Fields) : EmailBlock;

public sealed record EmailItems(
    string Heading,
    bool HeadingColon,
    bool Numbered,
    bool MarkSale,
    IReadOnlyList<EmailItem> Items,
    string TotalLabel,
    string Total) : EmailBlock;

public sealed record EmailQuote(string Heading, string Text) : EmailBlock;

public sealed record EmailCallout(string Text) : EmailBlock;

public sealed record EmailDocument(string Title, IReadOnlyList<EmailBlock> Blocks, string? Signature = null);

public sealed record EmailInlineImage(string ContentId, string FileName, string MediaType, byte[] Content);

public sealed record RenderedEmail(string Text, string Html, IReadOnlyList<EmailInlineImage> InlineImages);

public static class EmailLayout
{
    public const string Brand = "Vetcare";
    public const string SaleMark = "akcijska cijena";
    public const string PrescriptionMark = "(na recept)";

    private const string LogoContentId = "logo@vetcare";
    private const string LogoResource = "VetCare.Api.Email.logo.png";
    private const int LogoSize = 64;

    private const string Font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
    private const string PageBackground = "#f1ead9";
    private const string CardBackground = "#ffffff";
    private const string CardBorder = "#d2d1c0";
    private const string Divider = "#e3e5df";
    private const string Green = "#123726";
    private const string GreenText = "#1b4a34";
    private const string Ink = "#16241b";
    private const string InkSoft = "#4a5c4e";
    private const string Sale = "#a8432c";
    private const string QuoteBackground = "#faf7ef";
    private const string CalloutBackground = "#fcf3da";
    private const string CalloutBorder = "#c9a227";
    private const string CalloutText = "#5c450f";

    private static readonly string? LogoUrl = null;

    private static readonly Lazy<byte[]?> LogoBytes = new(LoadLogo);

    public static RenderedEmail Render(EmailDocument document) =>
        new(RenderText(document), RenderHtml(document, out var images), images);

    public static OutgoingEmail Apply(OutgoingEmail email, EmailDocument document)
    {
        var rendered = Render(document);
        return email with
        {
            TextBody = rendered.Text,
            HtmlBody = rendered.Html,
            InlineImages = rendered.InlineImages,
        };
    }

    private static string RenderText(EmailDocument document)
    {
        var parts = document.Blocks.Select(TextOf).ToList();
        if (!string.IsNullOrEmpty(document.Signature))
        {
            parts.Add(document.Signature);
        }

        return string.Join("\n\n", parts) + "\n";
    }

    private static string TextOf(EmailBlock block)
    {
        switch (block)
        {
            case EmailTitle title:
                return title.Text;
            case EmailParagraph paragraph:
                return string.Concat(paragraph.Spans.Select(s => s.Text));
            case EmailFields fields:
            {
                var lines = fields.Fields.Select(f => $"{f.Label}: {f.Value}");
                return fields.Heading is null
                    ? string.Join("\n", lines)
                    : fields.Heading + "\n" + string.Join("\n", lines);
            }

            case EmailItems items:
            {
                var text = new StringBuilder(items.Heading).Append(items.HeadingColon ? ":" : string.Empty);
                var index = 1;
                foreach (var item in items.Items)
                {
                    var amounts = $"{item.Quantity} × {item.UnitPrice} = {item.LineTotal}";
                    var sale = items.MarkSale && item.IsSale ? $" ({SaleMark})" : string.Empty;
                    var name = item.RequiresPrescription ? $"{item.Name} {PrescriptionMark}" : item.Name;
                    text.Append('\n').Append(items.Numbered
                        ? $"{index++}. {name}\n   {amounts}{sale}"
                        : $"- {name}: {amounts}{sale}");
                }

                return text.Append("\n\n").Append(items.TotalLabel).Append(": ").Append(items.Total).ToString();
            }

            case EmailQuote quote:
                return quote.Heading + ":\n" + quote.Text;
            case EmailCallout callout:
                return callout.Text;
            default:
                return string.Empty;
        }
    }

    private static string RenderHtml(EmailDocument document, out IReadOnlyList<EmailInlineImage> images)
    {
        var logo = LogoUrl is null ? LogoBytes.Value : null;
        images = logo is null ? [] : [new EmailInlineImage(LogoContentId, "vetcare-logo.png", "image/png", logo)];
        var logoSource = LogoUrl ?? (logo is null ? null : "cid:" + LogoContentId);
        var hasSignature = !string.IsNullOrEmpty(document.Signature);

        var html = new StringBuilder(8192)
            .Append("<!DOCTYPE html>\n<html lang=\"bs\">\n<head>\n<meta charset=\"utf-8\">\n")
            .Append("<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n")
            .Append("<meta name=\"color-scheme\" content=\"light\">\n")
            .Append("<meta name=\"supported-color-schemes\" content=\"light\">\n")
            .Append("<title>").Append(Encode(document.Title)).Append("</title>\n</head>\n")
            .Append("<body style=\"margin:0;padding:0;background-color:").Append(PageBackground).Append(";\">\n")
            .Append("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" bgcolor=\"").Append(PageBackground)
            .Append("\" style=\"width:100%;background-color:").Append(PageBackground).Append(";\">\n<tr>\n")
            .Append("<td align=\"center\" style=\"padding:24px 12px;\">\n")
            .Append("<table role=\"presentation\" width=\"600\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" bgcolor=\"").Append(CardBackground)
            .Append("\" style=\"width:100%;max-width:600px;border-collapse:separate;border-spacing:0;background-color:").Append(CardBackground)
            .Append(";border:1px solid ").Append(CardBorder).Append(";border-radius:8px;\">\n")
            .Append("<tr>\n<td align=\"center\" bgcolor=\"").Append(Green).Append("\" style=\"background-color:").Append(Green)
            .Append(";border-radius:7px 7px 0 0;padding:20px 16px;\">");

        if (logoSource is null)
        {
            html.Append("<span style=\"font-family:").Append(Font).Append(";font-size:22px;font-weight:700;color:#ffffff;\">").Append(Brand).Append("</span>");
        }
        else
        {
            html.Append("<img src=\"").Append(Encode(logoSource)).Append("\" width=\"").Append(LogoSize).Append("\" height=\"").Append(LogoSize)
                .Append("\" alt=\"").Append(Brand).Append("\" style=\"display:block;width:").Append(LogoSize).Append("px;height:").Append(LogoSize)
                .Append("px;border:0;outline:none;text-decoration:none;font-family:").Append(Font)
                .Append(";font-size:20px;font-weight:700;line-height:").Append(LogoSize).Append("px;color:#ffffff;text-align:center;\">");
        }

        html.Append("</td>\n</tr>\n<tr>\n<td style=\"padding:28px 28px ").Append(hasSignature ? "8px" : "28px")
            .Append(";font-family:").Append(Font).Append(";font-size:16px;line-height:1.6;color:").Append(Ink)
            .Append(";overflow-wrap:anywhere;word-break:break-word;").Append(hasSignature ? string.Empty : "border-radius:0 0 7px 7px;").Append("\">\n");

        foreach (var block in document.Blocks)
        {
            AppendBlock(html, block);
        }

        html.Append("</td>\n</tr>\n");

        if (hasSignature)
        {
            html.Append("<tr>\n<td style=\"padding:0 28px 24px;border-radius:0 0 7px 7px;font-family:").Append(Font).Append(";\">")
                .Append("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr><td style=\"padding-top:16px;border-top:1px solid ")
                .Append(Divider).Append(";font-size:15px;font-weight:700;color:").Append(GreenText).Append(";\">")
                .Append(Encode(document.Signature!)).Append("</td></tr></table></td>\n</tr>\n");
        }

        html.Append("</table>\n</td>\n</tr>\n</table>\n</body>\n</html>\n");
        return html.ToString();
    }

    private static void AppendBlock(StringBuilder html, EmailBlock block)
    {
        switch (block)
        {
            case EmailTitle title:
                html.Append("<h1 style=\"margin:0 0 20px;font-size:22px;line-height:1.3;font-weight:700;color:").Append(GreenText).Append(";\">")
                    .Append(Encode(title.Text)).Append("</h1>\n");
                break;

            case EmailParagraph paragraph:
                html.Append("<p style=\"margin:0 0 16px;font-size:16px;line-height:1.6;color:").Append(Ink).Append(";\">");
                foreach (var span in paragraph.Spans)
                {
                    AppendSpan(html, span.Text, span.Kind);
                }

                html.Append("</p>\n");
                break;

            case EmailFields fields:
                if (fields.Heading is not null)
                {
                    AppendSectionHeading(html, fields.Heading);
                }

                html.Append("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"margin:0 0 20px;\">\n");
                foreach (var field in fields.Fields)
                {
                    html.Append("<tr><td style=\"padding:0 0 12px;\">")
                        .Append("<div style=\"font-size:12px;line-height:1.4;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:").Append(InkSoft).Append(";\">")
                        .Append(Encode(field.Label)).Append("</div>")
                        .Append("<div style=\"font-size:16px;line-height:1.5;color:").Append(Ink).Append(";\">");
                    AppendSpan(html, field.Value, field.Kind);
                    html.Append("</div></td></tr>\n");
                }

                html.Append("</table>\n");
                break;

            case EmailItems items:
                AppendSectionHeading(html, items.Heading);
                html.Append("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"margin:0 0 20px;border-top:1px solid ").Append(Divider).Append(";\">\n");
                var index = 1;
                foreach (var item in items.Items)
                {
                    html.Append("<tr><td colspan=\"2\" style=\"padding:12px 0 2px;font-size:16px;line-height:1.45;font-weight:700;color:").Append(Ink).Append(";\">");
                    if (items.Numbered)
                    {
                        html.Append("<span style=\"color:").Append(InkSoft).Append(";font-weight:600;\">").Append(index++).Append(".&nbsp;</span>");
                    }

                    html.Append(Encode(item.Name));
                    if (item.RequiresPrescription)
                    {
                        html.Append(" <span style=\"color:").Append(CalloutText).Append(";font-weight:700;white-space:nowrap;\">")
                            .Append(Encode(PrescriptionMark)).Append("</span>");
                    }

                    html.Append("</td></tr>\n")
                        .Append("<tr><td style=\"padding:0 12px 12px 0;border-bottom:1px solid ").Append(Divider).Append(";font-size:15px;line-height:1.5;color:").Append(InkSoft).Append(";\">")
                        .Append("<span style=\"white-space:nowrap;\">").Append(item.Quantity).Append(" × ").Append(Encode(item.UnitPrice)).Append("</span>");
                    if (items.MarkSale && item.IsSale)
                    {
                        html.Append(" <span style=\"display:inline-block;padding:0 6px;border:1px solid ").Append(Sale).Append(";border-radius:4px;font-size:12px;font-weight:700;color:").Append(Sale).Append(";white-space:nowrap;\">")
                            .Append(SaleMark).Append("</span>");
                    }

                    html.Append("</td><td align=\"right\" style=\"padding:0 0 12px;border-bottom:1px solid ").Append(Divider).Append(";font-size:16px;line-height:1.5;font-weight:700;color:").Append(Ink).Append(";white-space:nowrap;vertical-align:bottom;\">")
                        .Append(Encode(item.LineTotal)).Append("</td></tr>\n");
                }

                html.Append("<tr><td style=\"padding:14px 12px 0 0;font-size:16px;font-weight:700;color:").Append(Ink).Append(";\">").Append(Encode(items.TotalLabel)).Append("</td>")
                    .Append("<td align=\"right\" style=\"padding:14px 0 0;font-size:22px;line-height:1.2;font-weight:800;color:").Append(GreenText).Append(";white-space:nowrap;\">")
                    .Append(Encode(items.Total)).Append("</td></tr>\n</table>\n");
                break;

            case EmailQuote quote:
                AppendSectionHeading(html, quote.Heading);
                html.Append("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"margin:0 0 20px;\"><tr>")
                    .Append("<td bgcolor=\"").Append(QuoteBackground).Append("\" style=\"padding:14px 16px;background-color:").Append(QuoteBackground)
                    .Append(";border-left:3px solid ").Append(GreenText).Append(";border-radius:4px;font-size:16px;line-height:1.6;color:").Append(Ink).Append(";\">")
                    .Append(Multiline(quote.Text)).Append("</td></tr></table>\n");
                break;

            case EmailCallout callout:
                html.Append("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"margin:0 0 20px;border-collapse:separate;\"><tr>")
                    .Append("<td bgcolor=\"").Append(CalloutBackground).Append("\" style=\"padding:14px 16px;background-color:").Append(CalloutBackground)
                    .Append(";border:1px solid ").Append(CalloutBorder).Append(";border-left:4px solid ").Append(CalloutBorder)
                    .Append(";border-radius:6px;font-size:16px;line-height:1.55;font-weight:700;color:").Append(CalloutText).Append(";\">")
                    .Append("<strong style=\"font-weight:700;color:").Append(CalloutText).Append(";\">")
                    .Append(Multiline(callout.Text)).Append("</strong></td></tr></table>\n");
                break;
        }
    }

    private static void AppendSectionHeading(StringBuilder html, string heading) =>
        html.Append("<h2 style=\"margin:8px 0 10px;font-size:13px;line-height:1.4;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:")
            .Append(GreenText).Append(";\">").Append(Encode(heading)).Append("</h2>\n");

    private static void AppendSpan(StringBuilder html, string text, EmailSpanKind kind)
    {
        var href = kind switch
        {
            EmailSpanKind.Phone => PhoneHref(text),
            EmailSpanKind.Email => MailHref(text),
            _ => null,
        };

        if (href is not null)
        {
            html.Append("<a href=\"").Append(Encode(href)).Append("\" style=\"color:").Append(GreenText)
                .Append(";font-weight:700;text-decoration:underline;").Append(kind == EmailSpanKind.Phone ? "white-space:nowrap;" : string.Empty)
                .Append("\">").Append(Encode(text)).Append("</a>");
        }
        else if (kind == EmailSpanKind.Plain)
        {
            html.Append(Multiline(text));
        }
        else
        {
            html.Append("<strong style=\"font-weight:700;color:").Append(Ink).Append(";\">").Append(Multiline(text)).Append("</strong>");
        }
    }

    private static string? PhoneHref(string phone)
    {
        var digits = new StringBuilder();
        foreach (var ch in phone.Trim())
        {
            if (char.IsAsciiDigit(ch) || (ch == '+' && digits.Length == 0))
            {
                digits.Append(ch);
            }
        }

        var count = digits.ToString().Count(char.IsAsciiDigit);
        return count is >= 6 and <= 15 ? "tel:" + digits : null;
    }

    private static string? MailHref(string email)
    {
        var trimmed = email.Trim();
        if (!CustomerFieldRules.IsValidEmail(trimmed))
        {
            return null;
        }

        return "mailto:" + Uri.EscapeDataString(trimmed).Replace("%40", "@", StringComparison.Ordinal);
    }

    private static string Multiline(string text) =>
        Encode(text.Replace("\r\n", "\n").Replace('\r', '\n')).Replace("\n", "<br>");

    private static string Encode(string value) => WebUtility.HtmlEncode(value);

    private static byte[]? LoadLogo()
    {
        using var stream = typeof(EmailLayout).Assembly.GetManifestResourceStream(LogoResource);
        if (stream is null)
        {
            return null;
        }

        using var buffer = new MemoryStream();
        stream.CopyTo(buffer);
        return buffer.ToArray();
    }
}
