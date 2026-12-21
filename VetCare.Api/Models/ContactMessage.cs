namespace VetCare.Api.Models;

public static class ContactTopics
{
    public const string ProductQuestion = "Pitanje o proizvodu";
    public const string OrderAndDelivery = "Narudžba i dostava";
    public const string Cooperation = "Saradnja";
    public const string Other = "Ostalo";

    public static readonly IReadOnlyList<string> All = [ProductQuestion, OrderAndDelivery, Cooperation, Other];
}

public class ContactMessage
{
    public int Id { get; set; }

    public DateTime CreatedAt { get; set; }

    public required string Name { get; set; }

    public string? Phone { get; set; }

    public string? Email { get; set; }

    public required string Topic { get; set; }

    public required string Message { get; set; }

    public bool IsRead { get; set; }

    public DateTime? EmailSentAt { get; set; }

    public string? EmailError { get; set; }
}
