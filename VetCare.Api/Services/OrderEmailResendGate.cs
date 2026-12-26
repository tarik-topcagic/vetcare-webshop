namespace VetCare.Api.Services;

public enum ResendGateResult
{
    Acquired,
    Busy,
    Limited,
}

public sealed class OrderEmailResendGate
{
    public const int MaxAttempts = 3;
    public static readonly TimeSpan Window = TimeSpan.FromHours(1);

    private readonly object sync = new();
    private readonly Dictionary<int, List<DateTimeOffset>> attempts = [];
    private readonly HashSet<int> running = [];

    public ResendGateResult TryEnter(int orderId, out TimeSpan retryAfter)
    {
        retryAfter = TimeSpan.Zero;
        var now = DateTimeOffset.UtcNow;

        lock (sync)
        {
            if (running.Contains(orderId))
            {
                return ResendGateResult.Busy;
            }

            PruneExpired(now);

            if (attempts.TryGetValue(orderId, out var times) && times.Count >= MaxAttempts)
            {
                retryAfter = times[0] + Window - now;
                return ResendGateResult.Limited;
            }

            if (times is null)
            {
                times = [];
                attempts[orderId] = times;
            }

            times.Add(now);
            running.Add(orderId);
            return ResendGateResult.Acquired;
        }
    }

    public void Exit(int orderId)
    {
        lock (sync)
        {
            running.Remove(orderId);
        }
    }

    public void Forget(int orderId)
    {
        lock (sync)
        {
            attempts.Remove(orderId);
        }
    }

    private void PruneExpired(DateTimeOffset now)
    {
        foreach (var (orderId, times) in attempts.ToList())
        {
            times.RemoveAll(t => now - t >= Window);
            if (times.Count == 0)
            {
                attempts.Remove(orderId);
            }
        }
    }
}
