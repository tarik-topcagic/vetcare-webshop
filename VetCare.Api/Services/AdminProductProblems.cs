namespace VetCare.Api.Services;

public static class AdminProductProblems
{
    public static List<string> Build(bool hasCategory, bool hasImage, decimal? price, bool priceOnRequest, string description)
    {
        var problems = new List<string>();
        if (!hasCategory) problems.Add("Bez kategorije");
        if (!hasImage) problems.Add("Bez slike");
        if (price is null && !priceOnRequest) problems.Add("Bez cijene");
        if (description.Trim().Length < 50) problems.Add("Bez opisa");
        return problems;
    }
}
