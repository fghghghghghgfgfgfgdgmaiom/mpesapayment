// /api/b2c.js
import crypto from "crypto";

export default async function handler(req, res) {
  try {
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

    if (!CONSUMER_KEY || !CONSUMER_SECRET || !CERTIFICATE) {
      return res.status(500).json({ error: "Missing required environment variables" });
    }

    // Trim credentials to avoid whitespace issues
    const consumerKey = CONSUMER_KEY.trim();
    const consumerSecret = CONSUMER_SECRET.trim();
    const initiatorName = INITIATOR_NAME.trim();
    const initiatorPassword = INITIATOR_PASSWORD.trim();
    const shortcode = SHORTCODE.trim();

    // 1️⃣ Generate OAuth access token (production URL)
    const tokenResp = await fetch(
      "https://api.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials",
      {
        headers: {
          Authorization:
            "Basic " +
            Buffer.from(`${consumerKey}:${consumerSecret}`).toString("base64"),
        },
      }
    );

    const tokenText = await tokenResp.text();
    if (!tokenText || tokenText.trim() === "") {
      console.error("Empty response from token endpoint", tokenResp.status);
      return res.status(500).json({ error: `Empty token response: ${tokenResp.status}` });
    }

    let tokenData;
    try {
      tokenData = JSON.parse(tokenText);
    } catch (err) {
      console.error("Failed to parse token JSON. Raw response:", tokenText);
      return res.status(500).json({ error: "Failed to parse token JSON", raw: tokenText });
    }

    if (!tokenData.access_token) {
      console.error("No access token in response:", tokenText);
      return res.status(500).json({ error: "Access token not found", raw: tokenText });
    }

    // 2️⃣ Encrypt initiator password using production PEM certificate
    const cert = CERTIFICATE.replace(/\\n/g, "\n");
    let securityCredential;
    try {
      const encrypted = crypto.publicEncrypt(cert, Buffer.from(initiatorPassword, "utf8"));
      securityCredential = encrypted.toString("base64");
    } catch (err) {
      console.error("Failed to encrypt password", err);
      return res.status(500).json({ error: "Encryption failed", details: err.message });
    }

    // 3️⃣ Build B2C payload
    const payload = {
      InitiatorName: initiatorName,
      SecurityCredential: securityCredential,
      CommandID: "BusinessPayment",
      Amount: 10, // Change or make dynamic as needed
      PartyA: shortcode,
      PartyB: "2547XXXXXXXX", // Recipient phone number
      Remarks: "Production Payment",
      QueueTimeOutURL: QUEUE_TIMEOUT_URL,
      ResultURL: RESULT_URL,
    };

    // 4️⃣ Send B2C request (production URL)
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
    if (!b2cText || b2cText.trim() === "") {
      console.error("Empty response from B2C endpoint", b2cResp.status);
      return res.status(500).json({ error: `Empty B2C response: ${b2cResp.status}` });
    }

    let b2cData;
    try {
      b2cData = JSON.parse(b2cText);
    } catch (err) {
      console.error("Failed to parse B2C JSON. Raw response:", b2cText);
      return res.status(500).json({ error: "Failed to parse B2C JSON", raw: b2cText });
    }

    // 5️⃣ Return B2C response
    res.status(200).json(b2cData);

  } catch (err) {
    console.error("Unexpected error in /api/b2c:", err);
    res.status(500).json({ error: err.message });
  }
}
