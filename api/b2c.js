
import crypto from "crypto";

export default async function handler(req, res) {
  try {
    // 🔒 Get environment variables
    const {
      CONSUMER_KEY,
      CONSUMER_SECRET,
      INITIATOR_NAME,
      INITIATOR_PASSWORD,
      SHORTCODE,
      CERTIFICATE,
      RESULT_URL,
      QUEUE_TIMEOUT_URL,
    } = process.env;

    if (!CONSUMER_KEY || !CERTIFICATE) {
      return res.status(500).json({ error: "Missing environment variables" });
    }

    // 1️⃣ Generate OAuth access token
    const tokenResp = await fetch(
      "https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials",
      {
        headers: {
          Authorization:
            "Basic " +
            Buffer.from(`${CONSUMER_KEY}:${CONSUMER_SECRET}`).toString("base64"),
        },
      }
    );

    const tokenData = await tokenResp.json();
    const accessToken = tokenData.access_token;

    if (!accessToken) {
      return res.status(500).json({ error: "Failed to get access token" });
    }

    // 2️⃣ Encrypt initiator password with certificate
    const cert = CERTIFICATE.replace(/\\n/g, "\n"); // convert \n to newlines
    const encrypted = crypto.publicEncrypt(cert, Buffer.from(INITIATOR_PASSWORD, "utf8"));
    const securityCredential = encrypted.toString("base64");

    // 3️⃣ Build B2C payload
    const payload = {
      InitiatorName: INITIATOR_NAME,
      SecurityCredential: securityCredential,
      CommandID: "BusinessPayment",
      Amount: 10,
      PartyA: SHORTCODE,
      PartyB: "2547XXXXXXXX", // recipient
      Remarks: "Test Payment",
      QueueTimeOutURL: QUEUE_TIMEOUT_URL,
      ResultURL: RESULT_URL,
    };

    // 4️⃣ Send B2C request
    const b2cResp = await fetch(
      "https://sandbox.safaricom.co.ke/mpesa/b2c/v1/paymentrequest",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      }
    );

    const data = await b2cResp.json();
    res.status(200).json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
}
