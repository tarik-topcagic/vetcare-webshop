using System.Text.RegularExpressions;

namespace VetCare.Api.Services;

public static partial class CustomerFieldRules
{
    public const int NameMin = 2;
    public const int NameMax = 100;
    public const int EmailMax = 200;
    public const int PhoneMin = 6;
    public const int PhoneMax = 25;

    [GeneratedRegex(@"^[^@\s]+@[^@\s.]+(\.[^@\s.]+)+$")]
    private static partial Regex EmailPattern();

    [GeneratedRegex(@"^[0-9 +\-()/]+$")]
    private static partial Regex PhonePattern();

    public static void AddError(Dictionary<string, List<string>> errors, string field, string message)
    {
        if (!errors.TryGetValue(field, out var list))
        {
            list = [];
            errors[field] = list;
        }

        list.Add(message);
    }

    public static bool IsValidEmail(string email) =>
        email.Length > 0
        && email.Length <= EmailMax
        && EmailPattern().IsMatch(email)
        && System.Net.Mail.MailAddress.TryCreate(email, out _);

    public static void ValidateName(Dictionary<string, List<string>> errors, string field, string name)
    {
        if (name.Length == 0)
        {
            AddError(errors, field, "Unesite ime i prezime.");
        }
        else if (name.Length < NameMin)
        {
            AddError(errors, field, $"Ime i prezime mora imati najmanje {NameMin} znaka.");
        }
        else if (name.Length > NameMax)
        {
            AddError(errors, field, $"Ime i prezime može imati najviše {NameMax} znakova.");
        }
    }

    public static void ValidateEmail(Dictionary<string, List<string>> errors, string field, string email)
    {
        if (email.Length == 0)
        {
            AddError(errors, field, "Unesite email adresu.");
        }
        else if (email.Length > EmailMax)
        {
            AddError(errors, field, $"Email adresa može imati najviše {EmailMax} znakova.");
        }
        else if (!IsValidEmail(email))
        {
            AddError(errors, field, "Unesite ispravnu email adresu (npr. ime@primjer.ba).");
        }
    }

    public static void ValidatePhone(Dictionary<string, List<string>> errors, string field, string phone)
    {
        if (phone.Length == 0)
        {
            AddError(errors, field, "Unesite broj telefona.");
        }
        else if (!PhonePattern().IsMatch(phone))
        {
            AddError(errors, field, "Broj telefona može sadržavati samo cifre, razmake i znakove + - ( ) /.");
        }
        else if (phone.Length < PhoneMin || phone.Length > PhoneMax || phone.Count(char.IsAsciiDigit) < PhoneMin)
        {
            AddError(errors, field, $"Broj telefona mora imati od {PhoneMin} do {PhoneMax} znakova i najmanje {PhoneMin} cifara.");
        }
    }
}
