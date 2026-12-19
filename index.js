const PRICE_PAISE = 9900;
const CURRENCY = "INR";
const PRODUCT_ID = "first-job-without-experience";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const allowedOrigin = `https://${env.SITE_HOST}`;
    const corsHeaders = {
      "Access-Control-Allow-Origin": origin === allowedOrigin ? origin : allowedOrigin,
      "Access-Control-Allow-Methods": "POST, OPTIONS, GET",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    };

    if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

    try {
      if (url.pathname === "/api/create-order" && request.method === "POST") {
        const order = await razorpayRequest(env, "/orders", {
          method: "POST",
          body: JSON.stringify({
            amount: PRICE_PAISE,
            currency: CURRENCY,
            receipt: `kc_${crypto.randomUUID().replaceAll("-", "").slice(0, 24)}`,
            notes: { product_id: PRODUCT_ID }
          })
        });
        return json({ orderId: order.id, amount: order.amount, currency: order.currency, keyId: env.RAZORPAY_KEY_ID }, 200, corsHeaders);
      }

      if (url.pathname === "/api/verify-payment" && request.method === "POST") {
        const body = await request.json();
        const orderId = String(body.razorpay_order_id || "");
        const paymentId = String(body.razorpay_payment_id || "");
        const signature = String(body.razorpay_signature || "");
        if (!/^order_[A-Za-z0-9]+$/.test(orderId) || !/^pay_[A-Za-z0-9]+$/.test(paymentId) || !signature) {
          return json({ error: "Invalid payment details." }, 400, corsHeaders);
        }

        const expected = await hmacHex(env.RAZORPAY_KEY_SECRET, `${orderId}|${paymentId}`);
        if (!constantTimeEqual(expected, signature)) return json({ error: "Payment signature could not be verified." }, 400, corsHeaders);

        // Confirm the payment status, amount and order directly with Razorpay.
        const payment = await razorpayRequest(env, `/payments/${paymentId}`, { method: "GET" });
        if (payment.order_id !== orderId || payment.amount !== PRICE_PAISE || payment.currency !== CURRENCY || payment.status !== "captured") {
          return json({ error: "Payment is not yet confirmed as captured. Please wait briefly and contact support if needed." }, 409, corsHeaders);
        }

        const token = await makeDownloadToken(env.DOWNLOAD_TOKEN_SECRET, paymentId, PRODUCT_ID, 15 * 60);
        return json({ downloadUrl: `/download?token=${encodeURIComponent(token)}` }, 200, corsHeaders);
      }

      if (url.pathname === "/download" && request.method === "GET") {
        const token = url.searchParams.get("token") || "";
        const verified = await verifyDownloadToken(env.DOWNLOAD_TOKEN_SECRET, token);
        if (!verified || verified.product !== PRODUCT_ID) return new Response("This download link is invalid or expired.", { status: 403 });
        const object = await env.EBOOKS.get("ebooks/first-job-without-experience.pdf");
        if (!object) return new Response("The e-book file has not been uploaded yet. Please contact kalamculturein@gmail.com.", { status: 404 });
        const headers = new Headers();
        object.writeHttpMetadata(headers);
        headers.set("Content-Type", "application/pdf");
        headers.set("Content-Disposition", 'attachment; filename="KalamCulture-First-Job-Without-Experience.pdf"');
        headers.set("Cache-Control", "private, no-store");
        return new Response(object.body, { headers });
      }

      return new Response("Not found", { status: 404 });
    } catch (error) {
      console.error("KalamCulture worker error:", error);
      return json({ error: "A server error occurred. Please try again or contact support." }, 500, corsHeaders);
    }
  }
};

async function razorpayRequest(env, path, options) {
  const credentials = btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`);
  const response = await fetch(`https://api.razorpay.com/v1${path}`, {
    ...options,
    headers: { "Authorization": `Basic ${credentials}`, "Content-Type": "application/json" }
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.description || "Razorpay API request failed.");
  return data;
}

async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(signature)].map(x => x.toString(16).padStart(2, "0")).join("");
}
function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return result === 0;
}
async function makeDownloadToken(secret, paymentId, product, ttlSeconds) {
  const payload = { payment: paymentId, product, exp: Math.floor(Date.now() / 1000) + ttlSeconds };
  const encoded = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(payload)))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  const sig = await hmacHex(secret, encoded);
  return `${encoded}.${sig}`;
}
async function verifyDownloadToken(secret, token) {
  try {
    const [encoded, signature] = token.split(".");
    if (!encoded || !signature || !constantTimeEqual(await hmacHex(secret, encoded), signature)) return null;
    const base64 = encoded.replaceAll("-", "+").replaceAll("_", "/");
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const payload = JSON.parse(new TextDecoder().decode(bytes));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch { return null; }
}
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers } });
}
