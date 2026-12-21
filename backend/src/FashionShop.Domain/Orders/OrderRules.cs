namespace FashionShop.Domain;

public static class OrderRules
{
    public static readonly TimeSpan WalletLifetime = TimeSpan.FromMinutes(10); // Thời gian chờ thanh toán ví điện tử.
    public static bool WaitingForWallet(Orders o) => o.PaymentMethod == "E_WALLET" && o.PaymentStatus != "PAID"; // Chờ thanh toán ví điện tử.

}
