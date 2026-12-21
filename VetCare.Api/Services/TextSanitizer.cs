using System.Globalization;
using System.Text;

namespace VetCare.Api.Services;

public static class TextSanitizer
{
    private static bool IsLineBreakLike(char ch) =>
        char.IsControl(ch)
        || CharUnicodeInfo.GetUnicodeCategory(ch) is UnicodeCategory.LineSeparator or UnicodeCategory.ParagraphSeparator;

    public static string SingleLine(string? value)
    {
        if (string.IsNullOrEmpty(value))
        {
            return string.Empty;
        }

        var sb = new StringBuilder(value.Length);
        var lastWasSpace = false;
        foreach (var ch in value)
        {
            var isSpace = char.IsWhiteSpace(ch) || IsLineBreakLike(ch);
            if (isSpace)
            {
                if (!lastWasSpace)
                {
                    sb.Append(' ');
                }

                lastWasSpace = true;
                continue;
            }

            sb.Append(ch);
            lastWasSpace = false;
        }

        return sb.ToString().Trim();
    }

    public static string MultiLine(string? value)
    {
        if (string.IsNullOrEmpty(value))
        {
            return string.Empty;
        }

        var normalized = value.Replace("\r\n", "\n").Replace('\r', '\n');
        var sb = new StringBuilder(normalized.Length);
        foreach (var ch in normalized)
        {
            if (ch == '\n')
            {
                sb.Append('\n');
            }
            else if (ch == '\t')
            {
                sb.Append(' ');
            }
            else if (CharUnicodeInfo.GetUnicodeCategory(ch) is UnicodeCategory.LineSeparator or UnicodeCategory.ParagraphSeparator)
            {
                sb.Append('\n');
            }
            else if (!char.IsControl(ch))
            {
                sb.Append(ch);
            }
        }

        return sb.ToString().Trim();
    }
}
