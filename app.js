const buyButton = document.getElementById("buy-button");
const statusBox = document.getElementById("status");
document.getElementById("year").textContent = new Date().getFullYear();

function showStatus(message) { statusBox.textContent = message; }

buyButton.addEventListener("click", async () => {
  if (!window.Razorpay) {
    showStatus("Checkout could not load. Please refresh and try again.");
    return;
  }
  buyButton.disabled = true;
  showStatus("Preparing secure checkout…");
  try {
    const orderResponse = await fetch("/api/create-order", { method: "POST" });
    const order = await orderResponse.json();
    if (!orderResponse.ok) throw new Error(order.error || "Could not create order.");

    const checkout = new Razorpay({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency,
      name: "KalamCulture",
      description: "First Job Without Experience — e-book",
      order_id: order.orderId,
      prefill: {},
      theme: { color: "#243329" },
      handler: async (payment) => {
        showStatus("Verifying your payment securely…");
        try {
          const verifyResponse = await fetch("/api/verify-payment", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              razorpay_order_id: payment.razorpay_order_id,
              razorpay_payment_id: payment.razorpay_payment_id,
              razorpay_signature: payment.razorpay_signature
            })
          });
          const result = await verifyResponse.json();
          if (!verifyResponse.ok) throw new Error(result.error || "Payment verification failed.");
          showStatus("Payment verified. Your download is starting…");
          window.location.href = result.downloadUrl;
        } catch (error) {
          showStatus(error.message + " If money was deducted, contact kalamculturein@gmail.com with your payment ID.");
          buyButton.disabled = false;
        }
      },
      modal: {
        ondismiss: () => {
          showStatus("Checkout closed. You can try again whenever you're ready.");
          buyButton.disabled = false;
        }
      }
    });
    checkout.on("payment.failed", (event) => {
      showStatus(event.error?.description || "Payment failed. Please try again.");
      buyButton.disabled = false;
    });
    checkout.open();
  } catch (error) {
    showStatus(error.message || "Something went wrong. Please try again.");
    buyButton.disabled = false;
  }
});
