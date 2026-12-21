namespace VetCare.Api.Dtos;

public record ContactRequest(
    string? Name,
    string? Phone,
    string? Email,
    string? Topic,
    string? Message,
    string? Website,
    long? ElapsedMs);
