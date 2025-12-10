import fetch from "node-fetch";
import crypto from "crypto";

export default async function handler(req, res) {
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

  // 1️⃣ Generate Access Token
  const tokenResponse = await fetch(
    "https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials",
    {
      headers: {
        Authorization:
          "Basic " +
          Buffer.from(`${CONSUMER_KEY}:${CONSUMER_SECRET}`).toString("base64"),
      },
    }
  );
  const { access_token } = await tokenResponse.json();

  // 2️⃣ Generate SecurityCredential (RSA encrypt the password)
  const cert = CERTIFICATE.replace(/\\n/g, "\n"); // convert to proper newlines
  const buffer = Buffer.from(INITIATOR_PASSWORD, "utf8");
  const encrypted = crypto.publicEncrypt(cert, buffer);
  const securityCredential = encrypted.toString("base64");

  // 3️⃣ Prepare B2C request
  const b2cBody = {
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
  const b2cResponse = await fetch(
    "https://sandbox.safaricom.co.ke/mpesa/b2c/v1/paymentrequest",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(b2cBody),
    }
  );

  const data = await b2cResponse.json();
  res.status(200).json(data);
}
