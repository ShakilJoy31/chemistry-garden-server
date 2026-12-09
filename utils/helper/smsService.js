// services/smsService.js
const axios = require("axios");
const { SmsHistory, SmsAudienceContact } = require("../../models/attendence/sms.model");


/**
 * Send a single SMS immediately (or schedule it).
 * Returns { status: "sent" | "failed" | "scheduled", apiResponse?, error? }
 */
async function sendSingleSms({ phoneNo, message, scheduledAt = null, audienceId = null }) {
  if (!phoneNo) {
    return { status: "failed", error: "Phone number is required" };
  }
  if (!message) {
    return { status: "failed", error: "Message is required" };
  }

  // 🔁 Scheduled path
  if (scheduledAt && new Date(scheduledAt) > new Date()) {
    await SmsHistory.create({
      phoneNo,
      message,
      status: "scheduled",
      scheduledAt,
      audienceId,
    });
    return { status: "scheduled" };
  }

  // 📤 Immediate send
  try {
    const url =
      `${process.env.SMS_API_URL}?api_key=${process.env.SMS_API_KEY}` +
      `&type=text&number=${phoneNo}` +
      `&senderid=${process.env.SMS_SENDER_ID}` +
      `&message=${encodeURIComponent(message)}`;

    const response = await axios.get(url);
    const isSuccess = response.data?.response_code === 202;

    await SmsHistory.create({
      phoneNo,
      message,
      status: isSuccess ? "sent" : "failed",
      apiResponse: JSON.stringify(response.data),
      sentAt: isSuccess ? new Date() : null,
      audienceId,
    });

    return {
      status: isSuccess ? "sent" : "failed",
      apiResponse: response.data,
    };
  } catch (err) {
    await SmsHistory.create({
      phoneNo,
      message,
      status: "failed",
      apiResponse: JSON.stringify({ error: err.message }),
      audienceId,
    });
    return { status: "failed", error: err.message };
  }
}

/**
 * Send the same SMS to every contact in an audience.
 */
async function sendBulkSms({ audienceId, message, scheduledAt = null }) {
  const contacts = await SmsAudienceContact.findAll({ where: { audienceId } });

  if (!contacts || contacts.length === 0) {
    return { error: "Audience has no contacts", results: [], successCount: 0, failCount: 0 };
  }

  const results = [];
  let successCount = 0;
  let failCount = 0;

  for (const contact of contacts) {
    const r = await sendSingleSms({
      phoneNo: contact.phoneNo,
      message,
      scheduledAt,
      audienceId,
    });
    if (r.status === "sent" || r.status === "scheduled") successCount++;
    else failCount++;
    results.push({ phoneNo: contact.phoneNo, ...r });
  }

  return { results, successCount, failCount };
}

module.exports = { sendSingleSms, sendBulkSms };