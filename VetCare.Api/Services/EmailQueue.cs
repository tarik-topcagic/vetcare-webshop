using System.Collections.Concurrent;
using System.Threading.Channels;

namespace VetCare.Api.Services;

public enum EmailJobKind
{
    Order,
    Contact,
}

public sealed record EmailJobOutcome(EmailSendResult? Owner, EmailSendResult? Customer);

public sealed class EmailJob
{
    private readonly TaskCompletionSource<EmailJobOutcome> completion =
        new(TaskCreationOptions.RunContinuationsAsynchronously);

    private EmailJob(EmailJobKind kind, int id, bool sendOwner, bool sendCustomer)
    {
        Kind = kind;
        Id = id;
        SendOwner = sendOwner;
        SendCustomer = sendCustomer;
    }

    public EmailJobKind Kind { get; }

    public int Id { get; }

    public bool SendOwner { get; }

    public bool SendCustomer { get; }

    public Task<EmailJobOutcome> Completion => completion.Task;

    public static EmailJob ForOrder(int orderId, bool sendOwner, bool sendCustomer) =>
        new(EmailJobKind.Order, orderId, sendOwner, sendCustomer);

    public static EmailJob ForContact(int messageId) =>
        new(EmailJobKind.Contact, messageId, true, false);

    public async Task<EmailJobOutcome?> WaitAsync(TimeSpan wait)
    {
        if (wait <= TimeSpan.Zero)
        {
            return Completion.IsCompleted ? await Completion : null;
        }

        try
        {
            return await Completion.WaitAsync(wait);
        }
        catch (TimeoutException)
        {
            return null;
        }
    }

    internal void Complete(EmailJobOutcome outcome) => completion.TrySetResult(outcome);
}

public sealed class EmailQueue
{
    public const int Capacity = 100;

    private readonly Channel<EmailJob> channel = Channel.CreateBounded<EmailJob>(new BoundedChannelOptions(Capacity)
    {
        FullMode = BoundedChannelFullMode.Wait,
        SingleReader = false,
        SingleWriter = false,
    });

    private readonly ConcurrentDictionary<int, byte> contactsInProgress = new();

    private volatile bool closed;

    internal ChannelReader<EmailJob> Reader => channel.Reader;

    public bool IsContactSending(int messageId) => contactsInProgress.ContainsKey(messageId);

    public bool TryEnqueue(EmailJob job, out EmailSendResult rejection)
    {
        if (job.Kind == EmailJobKind.Contact)
        {
            contactsInProgress[job.Id] = 0;
        }

        if (channel.Writer.TryWrite(job))
        {
            rejection = EmailSendResult.Sent();
            return true;
        }

        Finished(job);
        rejection = closed ? EmailSendResult.Interrupted() : EmailSendResult.QueueFull();
        return false;
    }

    internal void Finished(EmailJob job)
    {
        if (job.Kind == EmailJobKind.Contact)
        {
            contactsInProgress.TryRemove(job.Id, out _);
        }
    }

    internal void Close()
    {
        closed = true;
        channel.Writer.TryComplete();
    }
}
