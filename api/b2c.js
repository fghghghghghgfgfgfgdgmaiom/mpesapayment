// /api/b2c.js
import crypto from "crypto";

export default async function handler(req, res) {
  try {
    if (req.method !== "POST") {
      return res.status(405).json({ error: "Method not allowed. Use POST." });
    }

    const {
      PartyB,
      Amount
    } = req.body;

    if (!PartyB || !Amount) {
      return res.status(400).json({ error: "Missing PartyB or Amount in request body" });
    }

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

    // Trim credentials
    const consumerKey = CONSUMER_KEY.trim();
    const consumerSecret = CONSUMER_SECRET.trim();
    const initiatorName = INITIATOR_NAME.trim();
    const initiatorPassword = INITIATOR_PASSWORD.trim();
    const shortcode = SHORTCODE.trim();

    // 1️⃣ Generate OAuth token
    const tokenResp = await fetch(
      "https://api.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials",
      {
        headers: {
          Authorization:
            "Basic " + Buffer.from(`${consumerKey}:${consumerSecret}`).toString("base64"),
        },
      }
    );

    const tokenText = await tokenResp.text();
    if (!tokenText || tokenText.trim() === "") {
      return res.status(500).json({ error: `Empty token response: ${tokenResp.status}` });
    }

    let tokenData;
    try {
      tokenData = JSON.parse(tokenText);
    } catch (err) {
      return res.status(500).json({ error: "Failed to parse token JSON", raw: tokenText });
    }

    if (!tokenData.access_token) {
      return res.status(500).json({ error: "Access token not found", raw: tokenText });
    }

    // 2️⃣ Encrypt initiator password
    const cert = CERTIFICATE.replace(/\\n/g, "\n");
    const encrypted = crypto.publicEncrypt(cert, Buffer.from(initiatorPassword, "utf8"));
    const securityCredential = encrypted.toString("base64");

    // 3️⃣ Build B2C payload dynamically
    const payload = {
      InitiatorName: initiatorName,
      SecurityCredential: securityCredential,
      CommandID: "BusinessPayment",
      Amount: Amount,
      PartyA: shortcode,
      PartyB: PartyB, // dynamic recipient from Postman
      Remarks: "Production Payment",
      QueueTimeOutURL: QUEUE_TIMEOUT_URL,
      ResultURL: RESULT_URL,
    };

    // 4️⃣ Send B2C request
    const b2cResp = await fetch(
      "https://api.safaricom.co.ke/mpesa/b2c/v1/paymentrequest",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      }
    );

    const b2cText = await b2cResp.text();
    let b2cData;
    try {
      b2cData = JSON.parse(b2cText);
    } catch (err) {
      return res.status(500).json({ error: "Failed to parse B2C JSON", raw: b2cText });
    }

    res.status(200).json(b2cData);

  } catch (err) {
    console.error("Error in /api/b2c:", err);
    res.status(500).json({ error: err.message });
  }
}
