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

    const tokenText = await tokenResp.text();
    let tokenData;
    try {
      tokenData = JSON.parse(tokenText);
    } catch (err) {
      console.error("Failed to parse token JSON. Raw response:", tokenText);
      throw err;
    }

    if (!tokenData.access_token) {
      throw new Error("Access token not found in response");
    }

    // 2️⃣ Encrypt initiator password
    const cert = CERTIFICATE.replace(/\\n/g, "\n");
    const encrypted = crypto.publicEncrypt(cert, Buffer.from(INITIATOR_PASSWORD, "utf8"));
    const securityCredential = encrypted.toString("base64");

    // 3️⃣ Prepare B2C payload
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
    const b2cResp = await fetch("https://sandbox.safaricom.co.ke/mpesa/b2c/v1/paymentrequest", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const b2cText = await b2cResp.text();
    let b2cData;
    try {
      b2cData = JSON.parse(b2cText);
    } catch (err) {
      console.error("Failed to parse B2C JSON. Raw response:", b2cText);
      throw err;
    }

    res.status(200).json(b2cData);
  } catch (err) {
    console.error("Error in /api/b2c:", err);
    res.status(500).json({ error: err.message });
  }
}
